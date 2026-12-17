import { ZodError } from 'zod';
import multer from 'multer';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http.js';

export function notFound(req, res) {
  res.status(404).json({ message: 'Endpoint tidak ditemukan' });
}

const pesanMulter = {
  LIMIT_FILE_SIZE: 'Ukuran satu foto maksimal 10 MB',
  LIMIT_FILE_COUNT: 'Maksimal 5 foto',
  LIMIT_UNEXPECTED_FILE: 'Jumlah atau nama field foto tidak sesuai',
};

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      message: 'Data tidak valid',
      errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ message: pesanMulter[err.code] || 'Upload gagal' });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });

  console.error(err);
  res.status(500).json({
    message: env.NODE_ENV === 'production' ? 'Terjadi kesalahan pada server' : err.message,
  });
}