import pg from 'pg';

pg.types.setTypeParser(1082, (v) => v);   // date stays "YYYY-MM-DD"
pg.types.setTypeParser(1700, Number);     // numeric becomes a number

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
pool.on('error', (e) => console.error('Database connection lost:', e.message));

export const query = async (sql, params) => (await pool.query(sql, params)).rows;

// Runs fn inside one transaction. Any error undoes everything.
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(async (sql, params) => (await client.query(sql, params)).rows);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
