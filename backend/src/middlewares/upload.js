import multer from 'multer';
import { HttpError } from '../utils/http.js';

export const MAX_FOTO = 5;

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: MAX_FOTO },
  fileFilter: (req, file, cb) =>
    file.mimetype.startsWith('image/')
      ? cb(null, true)
      : cb(new HttpError(400, 'Hanya file gambar yang diperbolehkan')),
});
// Untuk form yang mengirim foto sebelum ('foto') & sesudah ('foto_sesudah') sekaligus
export const uploadSebelumSesudah = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: MAX_FOTO * 2 },
  fileFilter: (req, file, cb) =>
    file.mimetype.startsWith('image/')
      ? cb(null, true)
      : cb(new HttpError(400, 'Hanya file gambar yang diperbolehkan')),
}).fields([{ name: 'foto', maxCount: MAX_FOTO }, { name: 'foto_sesudah', maxCount: MAX_FOTO }]);
