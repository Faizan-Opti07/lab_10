import { Transform } from 'class-transformer';
import { ValidateIf } from 'class-validator';

/** Trims strings before validation so length rules measure the trimmed text. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Trims and lower-cases an email so uniqueness is checked on the normalized value. */
export const NormalizeEmail = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );

/**
 * Explicit numeric conversion for query strings: only plain integer text such as "12"
 * becomes a number. "1.5", "abc", "1e2", " 3" and "" are left as-is so @IsInt() rejects them.
 */
export const ToStrictInt = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value,
  );

/** Explicit boolean conversion for query strings: only "true" / "false" are accepted. */
export const ToStrictBoolean = () =>
  Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  );

/**
 * Optional field for update DTOs: the property may be omitted, but if present it is
 * fully validated (unlike @IsOptional(), an explicit null is rejected).
 */
export const OptionalButNotNull = () =>
  ValidateIf((_obj: object, value: unknown) => value !== undefined);

/** Rejects strings that contain only whitespace (checked after Trim). */
export const NOT_BLANK = {
  message: '$property must not be empty or whitespace only',
};
