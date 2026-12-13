import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PoolClient } from 'pg';
import { trace } from '../common/request-context';
import { DatabaseService, Queryable } from '../database/database.service';
import { CreateProductDto, ProductQueryDto } from './products.schemas';

export interface Product {
  id: number;
  name: string;
  category: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  tag: string;
  imageUrl: string;
  stock: number;
  rating: number;
  reviewCount: number;
  highlights: string[];
  useCase: string;
}

const DEFAULT_IMAGE =
  'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=600&q=80';

const COLUMNS = `id, name, category, description, price, compare_at_price, tag, image_url,
                 stock, rating, review_count, highlights, use_case`;

// Only these fixed strings ever reach ORDER BY, never user input.
const ORDER_BY: Record<string, string> = {
  'price-asc': 'price ASC, id',
  'price-desc': 'price DESC, id',
  rating: 'rating DESC, id',
  name: 'name ASC',
};

function toProduct(r: any): Product {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    description: r.description,
    price: r.price,
    ...(r.compare_at_price !== null ? { compareAtPrice: r.compare_at_price } : {}),
    tag: r.tag,
    imageUrl: r.image_url,
    stock: r.stock,
    rating: r.rating,
    reviewCount: r.review_count,
    highlights: r.highlights,
    useCase: r.use_case,
  };
}

@Injectable()
export class ProductsService {
  // Educational, defensive cyber gear for VOID IN VACCUM STORE
  constructor(private readonly db: DatabaseService) {}

  async categories(): Promise<string[]> {
    const { rows } = await this.db.query('SELECT category FROM products GROUP BY category ORDER BY min(id)');
    return rows.map((r) => r.category);
  }

  async findAll(query: ProductQueryDto = {}) {
    trace('service', 'ProductsService.findAll', 'querying products table');
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };

    if (query.search) {
      // strpos instead of LIKE so % and _ in the search box are matched literally.
      add(`strpos(lower(name || ' ' || description || ' ' || category || ' ' || tag), lower(?)) > 0`, query.search);
    }
    if (query.tag) add('lower(tag) = lower(?)', query.tag);
    if (query.category) add('category = ?', query.category);
    if (query.minPrice !== undefined) add('price >= ?', query.minPrice);
    if (query.maxPrice !== undefined) add('price <= ?', query.maxPrice);
    if (query.inStock) where.push('stock > 0');

    const sql =
      `SELECT ${COLUMNS} FROM products` +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ` ORDER BY ${ORDER_BY[query.sort] || 'id'}`;

    const [{ rows }, categories] = await Promise.all([this.db.query(sql, params), this.categories()]);
    const data = rows.map(toProduct);
    return { total: data.length, categories, data };
  }

  async findOne(id: number, db?: Queryable) {
    trace('service', 'ProductsService.findOne', `lookup #${id}`);
    const { rows } = await this.db.query(`SELECT ${COLUMNS} FROM products WHERE id = $1`, [id], db);
    if (!rows.length) throw new NotFoundException(`Product with ID ${id} not found`);
    return toProduct(rows[0]);
  }

  /**
   * Must run inside a transaction. Locks the product rows, checks every line,
   * then takes the stock, so a failed order never leaves the catalog half-updated
   * and two shoppers can't buy the last unit at once. Prices always come from the server.
   */
  async reserve(client: PoolClient, lines: { productId: number; quantity: number }[]) {
    trace('service', 'ProductsService.reserve', `${lines.length} line(s)`);
    const wanted = new Map<number, number>();
    for (const l of lines) wanted.set(l.productId, (wanted.get(l.productId) || 0) + l.quantity);

    const ids = [...wanted.keys()];
    const { rows } = await client.query(
      `SELECT ${COLUMNS} FROM products WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`,
      [ids],
    );
    const byId = new Map(rows.map((r) => [r.id as number, toProduct(r)]));

    const priced = [...wanted.entries()].map(([productId, quantity]) => {
      const p = byId.get(productId);
      if (!p) throw new NotFoundException(`Product with ID ${productId} not found`);
      if (p.stock < quantity) {
        throw new ConflictException(`Only ${p.stock} "${p.name}" left in stock (you asked for ${quantity}).`);
      }
      return { product: p, quantity };
    });

    for (const { product, quantity } of priced) {
      await client.query('UPDATE products SET stock = stock - $2 WHERE id = $1', [product.id, quantity]);
    }
    return priced.map(({ product, quantity }) => ({
      productId: product.id,
      name: product.name,
      price: product.price,
      quantity,
      lineTotal: product.price * quantity,
    }));
  }

  async create(dto: CreateProductDto) {
    trace('service', 'ProductsService.create', dto.name);
    const { rows } = await this.db.query(
      `INSERT INTO products (name, category, description, price, tag, image_url, stock, rating,
                             review_count, highlights, use_case)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 0, $8, $9)
       RETURNING ${COLUMNS}`,
      [
        dto.name,
        dto.category,
        dto.description,
        dto.price,
        (dto.tag || dto.category.replace('-', ' ')).toUpperCase(),
        dto.imageUrl || DEFAULT_IMAGE,
        dto.stock ?? 10,
        dto.highlights || [],
        dto.useCase || 'Authorised lab practice',
      ],
    );
    return { message: 'Product created successfully', product: toProduct(rows[0]) };
  }
}
