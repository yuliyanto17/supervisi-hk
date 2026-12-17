import app from './app.js';
import { env } from './config/env.js';
import { getPool } from './config/db.js';

try {
  await getPool();
  console.log('✔ SQL Server terhubung');
} catch (e) {
  console.error('✖ Gagal koneksi database:', e.message);
  process.exit(1);
}

app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`✔ API berjalan di http://localhost:${env.PORT}`);
});