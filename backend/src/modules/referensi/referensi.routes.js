import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { asyncHandler, HttpError } from '../../utils/http.js';
import { sinkronPetugas } from '../../utils/petugas-sync.js';
import { daftarBangsal } from '../../utils/bangsal.js';

const router = Router();

// Dipakai juga oleh modul scan
export async function getShifts() {
  const rows = await query(`
    SELECT id, nama,
           CONVERT(VARCHAR(5), jam_mulai, 108)   AS jam_mulai,
           CONVERT(VARCHAR(5), jam_selesai, 108) AS jam_selesai
    FROM shift ORDER BY jam_mulai`);
  // Saran shift: shift terakhir yang jam_mulai-nya sudah lewat.
  // Sebelum shift pertama -> shift pertama. Zona waktu = zona waktu server.
  const hhmm = new Date().toTimeString().slice(0, 5);
  let def = rows[0];
  for (const s of rows) if (s.jam_mulai <= hhmm) def = s;
  return rows.map((s) => ({ ...s, is_default: s.id === def?.id }));
}

router.get('/shift', asyncHandler(async (req, res) => res.json(await getShifts())));

// Petugas cleaning service: disinkronkan dari API KPI (unit_kerja = Cleaning Service)
router.get('/petugas', asyncHandler(async (req, res) => {
  await sinkronPetugas({ paksa: req.query.refresh === '1' });
  res.json(await query(
    `SELECT id, kode_petugas, nama, vendor FROM petugas WHERE is_active = 1 ORDER BY nama`
  ));
}));

router.get('/area', asyncHandler(async (req, res) => {
  res.json(await query(`
    SELECT a.id, a.kode_area, a.nama_area, a.gedung, a.lantai,
           t.id AS tipe_area_id, t.nama AS tipe_area
    FROM area a JOIN tipe_area t ON t.id = a.tipe_area_id
    WHERE a.is_active = 1 ORDER BY t.nama, a.nama_area`));
}));

// Tambah area baru oleh checker (dari form input supervisi).
// Kode dibuat otomatis: <PREFIX>-<nomor 3 digit>. Bangsal tidak bisa: diambil dari SIMRS (npm run migrate:bangsal).
const PREFIX_KODE = { SELASAR: 'SEL', TOILET: 'TOI', PENUNJANG: 'PEN' };
const areaBaruSchema = z.object({
  tipe_area_id: z.coerce.number().int().positive(),
  nama_area: z.string().trim().min(3, 'Nama area minimal 3 huruf').max(100),
  gedung: z.string().trim().max(50).nullish(),
  lantai: z.string().trim().max(20).nullish(),
});

router.post('/area', authenticate, requireRole('SUPERVISOR', 'ADMIN'), asyncHandler(async (req, res) => {
  const body = areaBaruSchema.parse(req.body ?? {});
  const area = await withTransaction(async (run) => {
    const [tipe] = await run(`SELECT id, kode, nama FROM tipe_area WHERE id = @id`, { id: body.tipe_area_id });
    if (!tipe) throw new HttpError(400, 'Jenis area tidak dikenal');
    const prefix = PREFIX_KODE[tipe.kode];
    if (!prefix) throw new HttpError(400, `Area ${tipe.nama} diambil dari SIMRS, tidak bisa ditambah manual`);

    const [dobel] = await run(
      `SELECT nama_area, is_active FROM area WITH (UPDLOCK, HOLDLOCK)
       WHERE tipe_area_id = @tipe AND LOWER(nama_area) = LOWER(@nama)`,
      { tipe: tipe.id, nama: body.nama_area });
    if (dobel) {
      throw new HttpError(409, dobel.is_active
        ? `Area "${dobel.nama_area}" sudah ada`
        : `Area "${dobel.nama_area}" sudah ada tetapi nonaktif. Hubungi admin untuk mengaktifkan.`);
    }

    const [{ nomor }] = await run(
      `SELECT ISNULL(MAX(TRY_CAST(SUBSTRING(kode_area, LEN(@prefix) + 2, 10) AS INT)), 0) + 1 AS nomor
       FROM area WITH (UPDLOCK, HOLDLOCK) WHERE kode_area LIKE @pola`,
      { prefix, pola: `${prefix}-%` });
    const kode = `${prefix}-${String(nomor).padStart(3, '0')}`;

    const [baru] = await run(
      `INSERT INTO area (kode_area, nama_area, tipe_area_id, gedung, lantai)
       OUTPUT INSERTED.id, INSERTED.kode_area, INSERTED.nama_area, INSERTED.gedung, INSERTED.lantai
       VALUES (@kode, @nama, @tipe, @gedung, @lantai)`,
      { kode, nama: body.nama_area, tipe: tipe.id, gedung: body.gedung || null, lantai: body.lantai || null });
    return { ...baru, tipe_area_id: tipe.id, tipe_area: tipe.nama };
  });
  res.status(201).json(area);
}));

// Area yang sudah disupervisi hari ini pada shift tertentu (penanda di AreaPicker)
router.get('/area-tersupervisi', asyncHandler(async (req, res) => {
  const { shift_id } = z.object({ shift_id: z.coerce.number().int().positive() }).parse(req.query);
  res.json(await query(`
    SELECT area_id, COUNT(*) AS jumlah
    FROM supervisi
    WHERE shift_id = @shift_id AND tanggal = CAST(SYSDATETIME() AS DATE) AND is_deleted = 0
    GROUP BY area_id`, { shift_id }));
}));

// Bangsal + ruangan dari SIMRS
router.get('/bangsal', asyncHandler(async (req, res) => res.json(await daftarBangsal())));

router.get('/tipe-area', asyncHandler(async (req, res) => {
  res.json(await query(`SELECT id, kode, nama FROM tipe_area ORDER BY nama`));
}));

router.get('/checker', asyncHandler(async (req, res) => {
  res.json(await query(
    `SELECT id, nama_lengkap FROM users WHERE role = 'SUPERVISOR' ORDER BY nama_lengkap`
  ));
}));

router.get('/kategori-skor', asyncHandler(async (req, res) => {
  res.json(await query(`SELECT id, nama, batas_min, warna FROM kategori_skor ORDER BY batas_min DESC`));
}));

// Indikator + pilihan nilai untuk satu jenis ceklis
router.get('/template/:id/indikator', asyncHandler(async (req, res) => {
  const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);

  const indikator = await query(`
    SELECT id, nama, skala_id, bobot, boleh_na
    FROM indikator
    WHERE template_id = @id AND is_active = 1
    ORDER BY urutan, id`, { id });

  const opsi = await query(`
    SELECT id, skala_id, label, skor, is_temuan, warna
    FROM skala_opsi
    WHERE skala_id IN (SELECT skala_id FROM indikator WHERE template_id = @id AND is_active = 1)
    ORDER BY skala_id, urutan`, { id });

  res.json(indikator.map((i) => ({
    ...i,
    opsi: opsi.filter((o) => o.skala_id === i.skala_id),
  })));
}));

router.get('/area-tersupervisi', async (req, res, next) => {
  try {
    const q = z.object({
      shift_id: z.coerce.number().int().positive(),
      tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }).parse(req.query);

    const pool = await getPool();
    const r = await pool.request()
      .input('shift_id', sql.Int, q.shift_id)
      .input('tanggal', sql.VarChar(10), q.tanggal ?? null)
      .query(`
        SELECT area_id, COUNT(*) AS jumlah
        FROM supervisi
        WHERE is_deleted = 0
          AND shift_id = @shift_id
          AND tanggal = ISNULL(CONVERT(date, @tanggal, 23), CAST(GETDATE() AS date))
        GROUP BY area_id`);
    res.json(r.recordset);
  } catch (e) { next(e); }
});

export default router;