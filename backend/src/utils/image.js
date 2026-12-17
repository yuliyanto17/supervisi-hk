import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { env } from '../config/env.js';
import { HttpError } from './http.js';

const root = path.resolve(env.UPLOAD_DIR);

export async function removeFiles(items = []) {
  await Promise.all(
    items.map((i) => fs.unlink(path.join(root, typeof i === 'string' ? i : i.path)).catch(() => {}))
  );
}

// Return: [{ path: '2025/06/uuid.jpg', ukuran_kb }]
export async function saveImages(files = []) {
  const saved = [];
  try {
    const now = new Date();
    const sub = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
    await fs.mkdir(path.join(root, sub), { recursive: true });

    for (const f of files) {
      let buf;
      try {
        buf = await sharp(f.buffer)
          .rotate()
          .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 78, mozjpeg: true })
          .toBuffer();
      } catch {
        throw new HttpError(400, `File "${f.originalname}" bukan gambar yang valid`);
      }
      const rel = `${sub}/${randomUUID()}.jpg`;
      await fs.writeFile(path.join(root, rel), buf);
      saved.push({ path: rel, ukuran_kb: Math.ceil(buf.length / 1024) });
    }
    return saved;
  } catch (e) {
    await removeFiles(saved);
    throw e;
  }
}

export const fotoUrl = (p) => `/uploads/${p}`;