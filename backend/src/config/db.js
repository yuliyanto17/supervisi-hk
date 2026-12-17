import sql from 'mssql';
import { env } from './env.js';

const config = {
  server: env.DB_SERVER,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  // useUTC false: kolom DATETIME2 berisi jam lokal server (SYSDATETIME), bukan UTC
  options: { encrypt: env.DB_ENCRYPT, trustServerCertificate: true, useUTC: false },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
  requestTimeout: 30000,
};

let poolPromise;
export function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(config).connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

// Pasang parameter. Nilai biasa -> tipe otomatis.
// Tipe eksplisit: { type: sql.NVarChar(100), value: 'abc' }
function bind(request, params) {
  for (const [name, p] of Object.entries(params)) {
    if (p && typeof p === 'object' && 'type' in p && 'value' in p) {
      request.input(name, p.type, p.value);
    } else {
      request.input(name, p);
    }
  }
  return request;
}

// SELECT / INSERT biasa -> return array baris
export async function query(text, params = {}) {
  const pool = await getPool();
  const result = await bind(pool.request(), params).query(text);
  return result.recordset ?? [];
}

// Transaksi: fn menerima fungsi run(text, params)
export async function withTransaction(fn) {
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const run = async (text, params = {}) => {
      const result = await bind(new sql.Request(tx), params).query(text);
      return result.recordset ?? [];
    };
    const out = await fn(run);
    await tx.commit();
    return out;
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export { sql };