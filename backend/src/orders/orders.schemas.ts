import { Schema } from '../common/pipes/schema-validation.pipe';

export const SHIPPING_METHODS = {
  standard: { label: 'Standard (3–5 days)', price: 5 },
  express: { label: 'Express (1–2 days)', price: 12 },
  pickup: { label: 'Campus pickup', price: 0 },
} as const;

export const PROMO_CODES: Record<string, number> = {
  BLUETEAM10: 0.1,
  STUDENT15: 0.15,
};

export interface CreateOrderDto {
  firstName: string;
  lastName: string;
  email: string;
  address: string;
  city: string;
  shipping: keyof typeof SHIPPING_METHODS;
  promoCode?: string;
  items: { productId: number; quantity: number }[];
  ethicsAccepted: true;
}

const NAME = /^[\p{L}][\p{L} .'-]*$/u;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const createOrderSchema: Schema = {
  firstName: { type: 'string', required: true, minLength: 2, maxLength: 40, pattern: NAME, patternMessage: 'should only contain letters' },
  lastName: { type: 'string', required: true, minLength: 2, maxLength: 40, pattern: NAME, patternMessage: 'should only contain letters' },
  email: { type: 'string', required: true, maxLength: 120, pattern: EMAIL, patternMessage: 'must be a valid email address' },
  address: { type: 'string', required: true, minLength: 5, maxLength: 160 },
  city: { type: 'string', required: true, minLength: 2, maxLength: 60 },
  shipping: { type: 'string', enum: Object.keys(SHIPPING_METHODS), default: 'standard' },
  promoCode: { type: 'string', maxLength: 20 },
  items: {
    type: 'array',
    required: true,
    minItems: 1,
    maxItems: 20,
    items: {
      type: 'object',
      shape: {
        productId: { type: 'integer', required: true, min: 1 },
        quantity: { type: 'integer', required: true, min: 1, max: 10 },
      },
    },
  },
  ethicsAccepted: {
    type: 'boolean',
    required: true,
    equals: true,
    equalsMessage: 'you must agree to use the gear only on systems you own or are authorised to test',
  },
};

export const orderQuerySchema: Schema = {
  email: { type: 'string', maxLength: 120 },
  status: { type: 'string', enum: ['PENDING', 'CONFIRMED', 'DELIVERED'] },
};

export const trackOrderSchema: Schema = {
  email: { type: 'string', required: true, pattern: EMAIL, patternMessage: 'must be a valid email address' },
};
