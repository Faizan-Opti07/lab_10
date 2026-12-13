import { Injectable } from '@nestjs/common';
import { trace } from '../common/request-context';
import { DatabaseService } from '../database/database.service';
import { ProductsService } from '../products/products.service';

export interface Review {
  id: number;
  rating: number;
  comment: string;
  author: string;
  tag: string;
  productId?: number;
  productName?: string;
  createdAt: string;
}

const SELECT_REVIEWS = `
  SELECT r.id, r.rating, r.comment, r.author, r.tag, r.product_id, p.name AS product_name, r.created_at
    FROM reviews r
    LEFT JOIN products p ON p.id = r.product_id`;

function toReview(r: any): Review {
  return {
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    author: r.author,
    tag: r.tag,
    ...(r.product_id ? { productId: r.product_id, productName: r.product_name } : {}),
    createdAt: new Date(r.created_at).toISOString(),
  };
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly productsService: ProductsService,
  ) {}

  async findAll(query: { rating?: number; productId?: number; search?: string } = {}) {
    trace('service', 'ReviewsService.findAll');
    const where: string[] = [];
    const params: unknown[] = [];
    if (query.rating) {
      params.push(query.rating);
      where.push(`r.rating = $${params.length}`);
    }
    if (query.productId) {
      params.push(query.productId);
      where.push(`r.product_id = $${params.length}`);
    }
    if (query.search) {
      params.push(query.search);
      const p = `lower($${params.length})`;
      where.push(`(strpos(lower(r.comment), ${p}) > 0 OR strpos(lower(r.author), ${p}) > 0)`);
    }
    const { rows } = await this.db.query(
      SELECT_REVIEWS + (where.length ? ` WHERE ${where.join(' AND ')}` : '') + ' ORDER BY r.created_at DESC, r.id DESC',
      params,
    );
    const data = rows.map(toReview);
    const average = data.length ? Math.round((data.reduce((s, r) => s + r.rating, 0) / data.length) * 10) / 10 : 0;
    return { total: data.length, average, data };
  }

  async create(dto: { rating: number; comment: string; author: string; tag?: string; productId?: number }) {
    trace('service', 'ReviewsService.create');
    // 404 if the product doesn't exist.
    const product = dto.productId ? await this.productsService.findOne(dto.productId) : undefined;
    const { rows } = await this.db.query(
      `INSERT INTO reviews (rating, comment, author, tag, product_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, rating, comment, author, tag, product_id, created_at`,
      [dto.rating, dto.comment, dto.author, dto.tag || 'Verified Buyer', product?.id ?? null],
    );
    const review = toReview({ ...rows[0], product_name: product?.name });
    return { message: 'Review submitted, thank you!', review };
  }
}
