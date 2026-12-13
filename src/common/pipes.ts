import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
  ValidationPipe,
} from '@nestjs/common';

const MAX_ID = 2_147_483_647; // fits a 32-bit integer column (PostgreSQL INTEGER)

/**
 * Validates numeric route IDs before the controller runs.
 * Accepts only positive whole numbers written as plain digits ("7"); rejects
 * "abc", "0", "-3", "1.5", "1e2" and values beyond the integer range.
 */
@Injectable()
export class ParseIdPipe implements PipeTransform<unknown, number> {
  transform(value: unknown, metadata: ArgumentMetadata): number {
    const raw = typeof value === 'string' ? value : String(value);
    if (!/^[1-9]\d*$/.test(raw) || Number(raw) > MAX_ID) {
      throw new BadRequestException(
        `${metadata.data ?? 'id'} must be a positive integer`,
      );
    }
    return Number(raw);
  }
}

/** Rejects update bodies that contain no fields (e.g. `{}`), after whitelist validation. */
@Injectable()
export class NonEmptyBodyPipe implements PipeTransform<object, object> {
  transform(value: object): object {
    const hasField =
      value !== null &&
      typeof value === 'object' &&
      Object.values(value).some((v) => v !== undefined);
    if (!hasField) {
      throw new BadRequestException(
        'Request body must contain at least one field to update',
      );
    }
    return value;
  }
}

/**
 * Global ValidationPipe (transform + whitelist + forbidNonWhitelisted).
 * Route params are left untouched here so ParseIdPipe sees the raw text; the stock
 * pipe would otherwise convert "1e2" to 100 before ParseIdPipe could reject it.
 */
export class AppValidationPipe extends ValidationPipe {
  constructor() {
    super({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      transformOptions: { enableImplicitConversion: false },
    });
  }

  protected override transformPrimitive(
    value: unknown,
    metadata: ArgumentMetadata,
  ): unknown {
    if (metadata.type === 'param') return value;
    return super.transformPrimitive(value, metadata);
  }
}
