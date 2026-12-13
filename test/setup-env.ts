// Test-only configuration (placeholder secret, never used outside tests).
process.env.JWT_SECRET =
  'test-only-secret-value-that-is-at-least-32-characters-long';
process.env.JWT_EXPIRES_IN = '15m';
process.env.BCRYPT_ROUNDS = '4';
process.env.SEED_ON_START = 'true';
process.env.ENABLE_RESET_ENDPOINT = 'true';
process.env.LIFECYCLE_TRACE = process.env.LIFECYCLE_TRACE ?? 'false';
