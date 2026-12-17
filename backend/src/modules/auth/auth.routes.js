import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../../config/db.js';
import { signToken, authenticate } from '../../middlewares/auth.js';
import { asyncHandler, HttpError } from '../../utils/http.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  message: { message: 'Terlalu banyak percobaan, coba lagi beberapa menit lagi' },
});

// Daftar checker untuk dropdown (publik)
router.get('/checker', asyncHandler(async (req, res) => {
  const rows = await query(`
    SELECT id, nama_lengkap,
           CASE WHEN password_hash IS NULL THEN 0 ELSE 1 END AS butuh_pin
    FROM users
    WHERE role = 'SUPERVISOR' AND is_active = 1
    ORDER BY nama_lengkap`);
  res.json(rows);
}));

// Pilih nama checker -> token (PIN hanya diminta bila user punya PIN)
router.post('/checker', limiter, asyncHandler(async (req, res) => {
  const { user_id, pin } = z.object({
    user_id: z.coerce.number().int().positive(),
    pin: z.string().max(20).optional(),
  }).parse(req.body);

  const [u] = await query(
    `SELECT id, nama_lengkap, role, password_hash
     FROM users WHERE id = @id AND role = 'SUPERVISOR' AND is_active = 1`,
    { id: user_id }
  );
  if (!u) throw new HttpError(404, 'Checker tidak ditemukan');
  if (u.password_hash && !(pin && (await bcrypt.compare(pin, u.password_hash)))) {
    throw new HttpError(401, 'PIN salah');
  }
  res.json({ token: signToken(u), user: { id: u.id, nama: u.nama_lengkap, role: u.role } });
}));

// Login admin (username + password)
router.post('/login', limiter, asyncHandler(async (req, res) => {
  const { username, password } = z.object({
    username: z.string().min(1).max(50),
    password: z.string().min(1).max(100),
  }).parse(req.body);

  const [u] = await query(
    `SELECT id, nama_lengkap, role, password_hash
     FROM users WHERE username = @username AND is_active = 1 AND password_hash IS NOT NULL`,
    { username }
  );
  if (!u || !(await bcrypt.compare(password, u.password_hash))) {
    throw new HttpError(401, 'Username atau password salah');
  }
  res.json({ token: signToken(u), user: { id: u.id, nama: u.nama_lengkap, role: u.role } });
}));

router.get('/me', authenticate, (req, res) => res.json(req.user));

export default router;