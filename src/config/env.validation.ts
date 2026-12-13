/** A duration such as "15m", "1h" or "1d". */
export type DurationString = `${number}${'s' | 'm' | 'h' | 'd'}`;

/** Typed, validated environment configuration. Secrets come only from the environment. */
export interface AppConfig {
  PORT: number;
  JWT_SECRET: string;
  /** Seconds (number) or a duration string such as "1h" / "30m". */
  JWT_EXPIRES_IN: number | DurationString;
  BCRYPT_ROUNDS: number;
  SEED_ON_START: boolean;
  ENABLE_RESET_ENDPOINT: boolean;
  LIFECYCLE_TRACE: boolean;
}

function toBool(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  throw new Error(`Expected "true" or "false" but received ${JSON.stringify(value)}`);
}

function toInt(
  name: string,
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return n;
}

export function validateEnv(raw: Record<string, unknown>): AppConfig {
  const secret = raw.JWT_SECRET;
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error(
      'JWT_SECRET must be set and at least 32 characters long (see .env.example)',
    );
  }

  const expiresValue = raw.JWT_EXPIRES_IN;
  const expiresRaw = (
    typeof expiresValue === 'string' || typeof expiresValue === 'number'
      ? String(expiresValue)
      : '1h'
  ).trim();
  if (!/^\d+$|^\d+(s|m|h|d)$/.test(expiresRaw)) {
    throw new Error(
      'JWT_EXPIRES_IN must be seconds (e.g. 3600) or a duration like 15m, 1h, 1d',
    );
  }
  // Plain digits mean seconds; jsonwebtoken would treat a digit *string* as milliseconds.
  const expiresIn = /^\d+$/.test(expiresRaw)
    ? Number(expiresRaw)
    : (expiresRaw as DurationString);

  return {
    PORT: toInt('PORT', raw.PORT, 3000, 1, 65535),
    JWT_SECRET: secret,
    JWT_EXPIRES_IN: expiresIn,
    BCRYPT_ROUNDS: toInt('BCRYPT_ROUNDS', raw.BCRYPT_ROUNDS, 10, 4, 15),
    SEED_ON_START: toBool(raw.SEED_ON_START, true),
    ENABLE_RESET_ENDPOINT: toBool(raw.ENABLE_RESET_ENDPOINT, false),
    LIFECYCLE_TRACE: toBool(raw.LIFECYCLE_TRACE, true),
  };
}
