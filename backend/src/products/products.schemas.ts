import { Schema } from '../common/pipes/schema-validation.pipe';

export const PRODUCT_CATEGORIES = [
  'malware-analysis',
  'hardware-tools',
  'network-tools',
  'apparel',
  'security-hardware',
  'books',
] as const;

export interface ProductQueryDto {
  search?: string;
  tag?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: 'featured' | 'price-asc' | 'price-desc' | 'rating' | 'name';
}

export const productQuerySchema: Schema = {
  search: { type: 'string', maxLength: 60 },
  tag: { type: 'string', maxLength: 40 },
  category: { type: 'string', enum: PRODUCT_CATEGORIES },
  minPrice: { type: 'number', coerce: true, min: 0 },
  maxPrice: { type: 'number', coerce: true, min: 0 },
  inStock: { type: 'boolean', coerce: true },
  sort: { type: 'string', enum: ['featured', 'price-asc', 'price-desc', 'rating', 'name'] },
};

export interface CreateProductDto {
  name: string;
  category: string;
  description: string;
  price: number;
  tag?: string;
  imageUrl?: string;
  stock?: number;
  highlights?: string[];
  useCase?: string;
}

export const createProductSchema: Schema = {
  name: { type: 'string', required: true, minLength: 3, maxLength: 80 },
  category: { type: 'string', required: true, enum: PRODUCT_CATEGORIES },
  description: { type: 'string', required: true, minLength: 10, maxLength: 300 },
  price: { type: 'number', required: true, min: 1, max: 10000 },
  tag: { type: 'string', maxLength: 40 },
  imageUrl: {
    type: 'string',
    maxLength: 300,
    pattern: /^https:\/\/\S+$/,
    patternMessage: 'must be an https:// URL',
  },
  stock: { type: 'integer', min: 0, max: 10000 },
  highlights: { type: 'array', maxItems: 5, items: { type: 'string', minLength: 2, maxLength: 60 } },
  useCase: { type: 'string', maxLength: 80 },
};
