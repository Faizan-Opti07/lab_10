import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import { trace } from '../request-context';

export type FieldRule = {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  required?: boolean;
  /** Turn query-string text into numbers/booleans before checking. */
  coerce?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  patternMessage?: string;
  enum?: readonly (string | number)[];
  /** Value must be exactly this (e.g. ethics checkbox must be true). */
  equals?: unknown;
  equalsMessage?: string;
  items?: FieldRule;
  minItems?: number;
  maxItems?: number;
  shape?: Schema;
  default?: unknown;
};

export type Schema = Record<string, FieldRule>;

export interface FieldError {
  field: string;
  message: string;
}

function validateValue(rule: FieldRule, raw: unknown, path: string, errors: FieldError[]): unknown {
  let value = raw;

  if (value === undefined || value === null || value === '') {
    if (rule.required) errors.push({ field: path, message: 'is required' });
    return rule.default;
  }

  if (rule.coerce && typeof value === 'string') {
    if (rule.type === 'number' || rule.type === 'integer') value = Number(value);
    if (rule.type === 'boolean') value = value === 'true' ? true : value === 'false' ? false : value;
  }

  switch (rule.type) {
    case 'string': {
      if (typeof value !== 'string') {
        errors.push({ field: path, message: 'must be text' });
        return undefined;
      }
      value = value.trim();
      const s = value as string;
      if (rule.minLength !== undefined && s.length < rule.minLength)
        errors.push({ field: path, message: `must be at least ${rule.minLength} characters` });
      if (rule.maxLength !== undefined && s.length > rule.maxLength)
        errors.push({ field: path, message: `must be at most ${rule.maxLength} characters` });
      if (rule.pattern && !rule.pattern.test(s))
        errors.push({ field: path, message: rule.patternMessage || 'has an invalid format' });
      break;
    }
    case 'number':
    case 'integer': {
      if (typeof value !== 'number' || Number.isNaN(value)) {
        errors.push({ field: path, message: 'must be a number' });
        return undefined;
      }
      if (rule.type === 'integer' && !Number.isInteger(value))
        errors.push({ field: path, message: 'must be a whole number' });
      if (rule.min !== undefined && value < rule.min)
        errors.push({ field: path, message: `must be ${rule.min} or more` });
      if (rule.max !== undefined && value > rule.max)
        errors.push({ field: path, message: `must be ${rule.max} or less` });
      break;
    }
    case 'boolean':
      if (typeof value !== 'boolean') errors.push({ field: path, message: 'must be true or false' });
      break;
    case 'array': {
      if (!Array.isArray(value)) {
        errors.push({ field: path, message: 'must be a list' });
        return undefined;
      }
      if (rule.minItems !== undefined && value.length < rule.minItems)
        errors.push({ field: path, message: `needs at least ${rule.minItems} item(s)` });
      if (rule.maxItems !== undefined && value.length > rule.maxItems)
        errors.push({ field: path, message: `can hold at most ${rule.maxItems} items` });
      if (rule.items) value = value.map((v, i) => validateValue(rule.items, v, `${path}[${i}]`, errors));
      break;
    }
    case 'object': {
      if (typeof value !== 'object' || Array.isArray(value)) {
        errors.push({ field: path, message: 'must be an object' });
        return undefined;
      }
      if (rule.shape) value = validateObject(rule.shape, value as Record<string, unknown>, `${path}.`, errors);
      break;
    }
  }

  if (rule.enum && !rule.enum.includes(value as string | number))
    errors.push({ field: path, message: `must be one of: ${rule.enum.join(', ')}` });
  if ('equals' in rule && value !== rule.equals)
    errors.push({ field: path, message: rule.equalsMessage || `must be ${String(rule.equals)}` });

  return value;
}

function validateObject(schema: Schema, input: Record<string, unknown>, prefix: string, errors: FieldError[]) {
  const out: Record<string, unknown> = {};
  // Whitelist: only fields declared in the schema survive the pipe.
  for (const [key, rule] of Object.entries(schema)) {
    const v = validateValue(rule, input?.[key], `${prefix}${key}`, errors);
    if (v !== undefined) out[key] = v;
  }
  return out;
}

/**
 * STAGE 4 — Pipe.
 * Validates, trims, coerces and whitelists @Body() / @Query() input against a
 * schema. Bad input is rejected with a 400 listing every problem at once.
 */
@Injectable()
export class SchemaValidationPipe implements PipeTransform {
  constructor(
    private readonly schema: Schema,
    private readonly label = 'payload',
  ) {}

  transform(value: unknown, metadata: ArgumentMetadata) {
    const errors: FieldError[] = [];
    const input = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
    const known = new Set(Object.keys(this.schema));
    const stripped = Object.keys(input).filter((k) => !known.has(k));

    const clean = validateObject(this.schema, input, '', errors);

    if (errors.length) {
      trace('pipe', 'SchemaValidationPipe', `${this.label} rejected (${errors.length} issue${errors.length > 1 ? 's' : ''})`);
      throw new BadRequestException({ message: `Invalid ${this.label}`, details: errors });
    }

    const note = stripped.length ? `, stripped ${stripped.join(', ')}` : '';
    trace('pipe', 'SchemaValidationPipe', `${metadata.type} ${this.label} valid${note}`);
    return clean;
  }
}
