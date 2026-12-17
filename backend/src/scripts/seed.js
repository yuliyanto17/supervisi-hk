import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { query, getPool } from '../config/db.js';

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');

async function upsertUser({ username, nama, hash, role }) {
  await query(
    `IF NOT EXISTS (SELECT 1 FROM users WHERE username = @username)
       INSERT INTO users(username, nama_lengkap, password_hash, role)
       VALUES (@username, @nama, @hash, @role)`,
    { username, nama, hash, role }
  );
  console.log(`  ✔ ${role}: ${username}`);
}

if (env.ADMIN_USERNAME && env.ADMIN_PASSWORD) {
  await upsertUser({
    username: env.ADMIN_USERNAME,
    nama: 'Administrator',
    hash: await bcrypt.hash(env.ADMIN_PASSWORD, 10),
    role: 'ADMIN',
  });
}

for (const nama of (env.SEED_SUPERVISORS || '').split(',').map((s) => s.trim()).filter(Boolean)) {
  await upsertUser({ username: slug(nama), nama, hash: null, role: 'SUPERVISOR' });
}

console.log('Seed selesai.');
await (await getPool()).close();
process.exit(0);