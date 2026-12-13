import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow, types } from 'pg';
import { DROP_SQL, SCHEMA_SQL } from './schema';
import { seed } from './seed';

// NUMERIC comes back from pg as a string by default; prices here fit safely in a JS number.
types.setTypeParser(types.builtins.NUMERIC, (v) => (v === null ? null : parseFloat(v)));

/** Something that can run a query: the pool, or a client inside a transaction. */
export type Queryable = Pick<Pool | PoolClient, 'query'>;

/**
 * One connection pool for the whole app.
 * Connection settings come from DATABASE_URL, or the standard PGHOST / PGPORT /
 * PGUSER / PGPASSWORD / PGDATABASE variables (see .env.example).
 */
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Database');
  readonly pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.PG_POOL_MAX) || 10,
    connectionTimeoutMillis: 3_000,
    // Stay under the interceptor's 5 s handler timeout.
    statement_timeout: 4_000,
  });

  async onModuleInit() {
    const client = await this.pool.connect().catch((err) => {
      throw new Error(
        `Could not connect to PostgreSQL (${err.message}). ` +
          'Check backend/.env and that the database exists (see backend/README.md → Database).',
      );
    });
    try {
      const { rows } = await client.query<{ db: string }>('SELECT current_database() AS db');
      const db = rows[0].db;

      if (process.env.DB_RESET === 'true') {
        // Wiping data is only allowed on a database whose name marks it as disposable.
        if (!db.endsWith('_test')) throw new Error(`DB_RESET=true refused: "${db}" is not a *_test database`);
        await client.query(DROP_SQL);
      }

      await client.query('BEGIN');
      await client.query(SCHEMA_SQL);
      const seeded = await seed(client);
      await client.query('COMMIT');
      this.logger.log(`Connected to "${db}"${seeded ? ', seeded starting data' : ''}`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  query<T extends QueryResultRow = any>(text: string, params?: unknown[], db: Queryable = this.pool) {
    return db.query<T>(text, params);
  }

  /** Runs fn inside BEGIN/COMMIT; any throw rolls everything back. */
  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}
