import sql from 'mssql';
import { env } from './env.js';
import { HttpError } from '../utils/http.js';

// Koneksi kedua (read-only) ke database SIMRS untuk data bangsal & ruangan.
export const simrsAktif = () => !!(env.SIMRS_DB_SERVER && env.SIMRS_DB_NAME);

let poolPromise;
function getPool() {
  if (!simrsAktif()) {
    throw new HttpError(503, 'Database SIMRS belum diatur (SIMRS_DB_* di .env backend)');
  }
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool({
      server: env.SIMRS_DB_SERVER,
      port: env.SIMRS_DB_PORT,
      database: env.SIMRS_DB_NAME,
      user: env.SIMRS_DB_USER,
      password: env.SIMRS_DB_PASSWORD,
      options: { encrypt: env.SIMRS_DB_ENCRYPT, trustServerCertificate: true, useUTC: false },
      pool: { max: 3, min: 0, idleTimeoutMillis: 30000 },
      requestTimeout: 30000,
    }).connect().catch((err) => {
      poolPromise = null;
      throw new HttpError(503, `Tidak dapat terhubung ke database SIMRS: ${err.message}`);
    });
  }
  return poolPromise;
}

export async function querySimrs(text) {
  const pool = await getPool();
  return (await pool.request().query(text)).recordset ?? [];
}
