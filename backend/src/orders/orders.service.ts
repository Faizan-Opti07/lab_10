import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { trace } from '../common/request-context';
import { DatabaseService } from '../database/database.service';
import { ProductsService } from '../products/products.service';
import { CreateOrderDto, PROMO_CODES, SHIPPING_METHODS } from './orders.schemas';

export interface OrderItem {
  productId: number;
  name: string;
  price: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  address: string;
  city: string;
  items: OrderItem[];
  shipping: { method: string; label: string; price: number };
  subtotal: number;
  discount: number;
  promoCode?: string;
  total: number;
  status: 'PENDING' | 'CONFIRMED' | 'DELIVERED';
  createdAt: string;
}

const FREE_SHIPPING_FROM = 100;
const money = (n: number) => Math.round(n * 100) / 100;

// Each order row comes back with its items aggregated as JSON, so one query fetches everything.
const SELECT_ORDERS = `
  SELECT o.*,
         COALESCE(
           (SELECT json_agg(json_build_object(
                     'productId', i.product_id, 'name', i.name, 'price', i.price,
                     'quantity', i.quantity, 'lineTotal', i.line_total) ORDER BY i.id)
              FROM order_items i WHERE i.order_id = o.id),
           '[]') AS items
    FROM orders o`;

function toOrder(r: any): Order {
  return {
    id: r.id,
    orderNumber: r.order_number,
    firstName: r.first_name,
    lastName: r.last_name,
    email: r.email,
    address: r.address,
    city: r.city,
    // json_agg turns NUMERIC into JSON numbers already.
    items: r.items,
    shipping: { method: r.shipping_method, label: r.shipping_label, price: r.shipping_price },
    subtotal: r.subtotal,
    discount: r.discount,
    ...(r.promo_code ? { promoCode: r.promo_code } : {}),
    total: r.total,
    status: r.status,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly productsService: ProductsService,
  ) {}

  async findAll(query: { email?: string; status?: string } = {}) {
    trace('service', 'OrdersService.findAll');
    const where: string[] = [];
    const params: unknown[] = [];
    if (query.email) {
      params.push(query.email);
      where.push(`strpos(lower(o.email), lower($${params.length})) > 0`);
    }
    if (query.status) {
      params.push(query.status);
      where.push(`o.status = $${params.length}`);
    }
    const { rows } = await this.db.query(
      SELECT_ORDERS + (where.length ? ` WHERE ${where.join(' AND ')}` : '') + ' ORDER BY o.id',
      params,
    );
    return { total: rows.length, data: rows.map(toOrder) };
  }

  async findOne(id: number) {
    trace('service', 'OrdersService.findOne', `lookup #${id}`);
    const { rows } = await this.db.query(`${SELECT_ORDERS} WHERE o.id = $1`, [id]);
    if (!rows.length) throw new NotFoundException(`Order with ID ${id} not found`);
    return toOrder(rows[0]);
  }

  /** Public tracking: needs both the order number and the email used. */
  async track(orderNumber: string, email: string) {
    trace('service', 'OrdersService.track', orderNumber);
    const { rows } = await this.db.query(
      `${SELECT_ORDERS} WHERE o.order_number = upper($1) AND lower(o.email) = lower($2)`,
      [orderNumber, email],
    );
    if (!rows.length) throw new NotFoundException('No order matches that number and email.');
    const { orderNumber: n, status, createdAt, items, total, shipping, city } = toOrder(rows[0]);
    return { orderNumber: n, status, createdAt, items, total, shipping, city };
  }

  quote(dto: Pick<CreateOrderDto, 'shipping' | 'promoCode'>, subtotal: number) {
    const promo = dto.promoCode?.toUpperCase();
    if (promo && !(promo in PROMO_CODES)) {
      throw new BadRequestException({
        message: 'Invalid order',
        details: [{ field: 'promoCode', message: `"${dto.promoCode}" is not an active code` }],
      });
    }
    const discount = promo ? money(subtotal * PROMO_CODES[promo]) : 0;
    const method = SHIPPING_METHODS[dto.shipping] || SHIPPING_METHODS.standard;
    const shippingPrice = dto.shipping === 'standard' && subtotal >= FREE_SHIPPING_FROM ? 0 : method.price;
    return {
      discount,
      promoCode: promo,
      shipping: { method: dto.shipping, label: method.label, price: shippingPrice },
      total: money(subtotal - discount + shippingPrice),
    };
  }

  async create(dto: CreateOrderDto) {
    trace('service', 'OrdersService.create', `${dto.items.length} cart line(s)`);
    // Validate promo before touching stock.
    this.quote(dto, 0);

    // Stock, order and items are saved together or not at all.
    const order = await this.db.transaction(async (client) => {
      const items = await this.productsService.reserve(client, dto.items);
      const subtotal = money(items.reduce((s, i) => s + i.lineTotal, 0));
      const q = this.quote(dto, subtotal);

      // Retry on the rare clash with an existing random order number.
      let row: any;
      for (let attempt = 0; !row && attempt < 5; attempt++) {
        const { rows } = await client.query(
          `INSERT INTO orders (order_number, first_name, last_name, email, address, city, shipping_method,
                               shipping_label, shipping_price, subtotal, discount, promo_code, total, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'CONFIRMED')
           ON CONFLICT (order_number) DO NOTHING
           RETURNING *`,
          [
            `VOID-${randomInt(10000, 99999)}`,
            dto.firstName,
            dto.lastName,
            dto.email.toLowerCase(),
            dto.address,
            dto.city,
            q.shipping.method,
            q.shipping.label,
            q.shipping.price,
            subtotal,
            q.discount,
            q.promoCode ?? null,
            q.total,
          ],
        );
        row = rows[0];
      }
      if (!row) throw new Error('Could not allocate a unique order number');

      for (const i of items) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, name, price, quantity, line_total)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [row.id, i.productId, i.name, i.price, i.quantity, i.lineTotal],
        );
      }
      return toOrder({ ...row, items });
    });

    trace('service', 'OrdersService.create', `saved ${order.orderNumber}, total $${order.total}`);
    return { message: 'Order placed successfully', order };
  }
}
