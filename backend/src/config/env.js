import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  DB_SERVER: z.string().min(1),
  DB_PORT: z.coerce.number().default(1433),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_ENCRYPT: z.string().default('false').transform((v) => v === 'true'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET minimal 32 karakter'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  UPLOAD_DIR: z.string().default('uploads'),
  ADMIN_USERNAME: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  SEED_SUPERVISORS: z.string().optional(),
  LOOKER_URL: z.string().optional().default(''),

  // API KPI: sumber data pegawai cleaning service (tabel petugas disinkronkan dari sini)
  KPI_API_URL: z.string().url().default('https://kpi.urip.care/api'),
  KPI_USERNAME: z.string().optional().default(''),
  KPI_PASSWORD: z.string().optional().default(''),
  KPI_UNIT_CS: z.string().default('Cleaning Service'),

  // Database SIMRS (read-only): daftar bangsal & ruangan. Kosongkan bila belum ada.
  SIMRS_DB_SERVER: z.string().optional().default(''),
  SIMRS_DB_PORT: z.coerce.number().default(1433),
  SIMRS_DB_NAME: z.string().optional().default(''),
  SIMRS_DB_USER: z.string().optional().default(''),
  SIMRS_DB_PASSWORD: z.string().optional().default(''),
  SIMRS_DB_ENCRYPT: z.string().default('false').transform((v) => v === 'true'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('✖ Konfigurasi .env tidak valid:');
  parsed.error.issues.forEach((i) => console.error(`  - ${i.path.join('.')}: ${i.message}`));
  process.exit(1);
}
export const env = parsed.data;