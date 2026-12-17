import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import path from 'path';
import { env } from './config/env.js';
import { query } from './config/db.js';
import { asyncHandler } from './utils/http.js';
import { notFound, errorHandler } from './middlewares/error.js';
import authRoutes from './modules/auth/auth.routes.js';
import scanRoutes from './modules/scan/scan.routes.js';
import referensiRoutes from './modules/referensi/referensi.routes.js';
import supervisiRoutes from './modules/supervisi/supervisi.routes.js';
import tindakLanjutRoutes from './modules/tindak-lanjut/tindak-lanjut.routes.js';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import configRoutes from './modules/config/config.routes.js';
import kebersihanRoutes from './modules/kebersihan/kebersihan.routes.js';

const app = express();

// CSP & HSTS dimatikan: server RS memakai HTTP, dan default helmet
// (upgrade-insecure-requests) akan membuat browser memaksa HTTPS lalu gagal memuat aset.
//
// Di belakang Nginx (127.0.0.1): percayai X-Forwarded-For hanya dari loopback,
// agar IP asli HP tercatat & rate limit tidak menganggap semua HP satu IP.
app.set('trust proxy', 'loopback');
app.use(helmet({
  contentSecurityPolicy: false,
  hsts: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({ origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(path.resolve(env.UPLOAD_DIR), { maxAge: '7d' }));

app.get('/api/health', asyncHandler(async (req, res) => {
  await query('SELECT 1 AS ok');
  res.json({ status: 'ok', waktu: new Date() });
}));

app.use('/api/auth', authRoutes);
app.use('/api/scan', scanRoutes);
app.use('/api/ref', referensiRoutes);
app.use('/api/supervisi', supervisiRoutes);
app.use('/api/tindak-lanjut', tindakLanjutRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/config', configRoutes);
app.use('/api/kebersihan', kebersihanRoutes);

// Sajikan frontend hasil build (produksi). Taruh SEBELUM app.use(notFound)
const dist = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h' }));
  app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}
app.use(notFound);
app.use(errorHandler);

export default app;