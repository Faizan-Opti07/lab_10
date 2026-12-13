/**
 * Drops every store table so the next `npm start` recreates and reseeds them.
 *   npm run db:reset
 */
import { Pool } from 'pg';
import { DROP_SQL } from './schema';

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const { rows } = await pool.query('SELECT current_database() AS db');
  await pool.query(DROP_SQL);
  await pool.end();
  console.log(`Dropped store tables in "${rows[0].db}". Start the API to recreate and reseed them.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
