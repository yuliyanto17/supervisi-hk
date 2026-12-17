import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http.js';

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, nama: user.nama_lengkap, role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

export function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Silakan pilih nama checker terlebih dahulu');
  try {
    const p = jwt.verify(token, env.JWT_SECRET);
    req.user = { id: p.sub, nama: p.nama, role: p.role };
    next();
  } catch {
    throw new HttpError(401, 'Sesi berakhir, silakan pilih nama checker kembali');
  }
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'Anda tidak memiliki akses'));