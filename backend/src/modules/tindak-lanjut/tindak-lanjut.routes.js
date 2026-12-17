import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, withTransaction, sql } from '../../config/db.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { upload, MAX_FOTO } from '../../middlewares/upload.js';
import { saveImages, removeFiles, fotoUrl } from '../../utils/image.js';
import { asyncHandler, HttpError } from '../../utils/http.js';
import { tanggal, idOpsional, idParam, paging } from '../../utils/validasi.js';
import { parseJson } from '../supervisi/supervisi.service.js';

const router = Router();

const FROM_SQL = `
  FROM tindak_lanjut t
  JOIN supervisi_detail d ON d.id = t.supervisi_detail_id
  JOIN supervisi s        ON s.id = d.supervisi_id AND s.is_deleted = 0
  JOIN area a             ON a.id = t.area_id
  JOIN tipe_area ta       ON ta.id = a.tipe_area_id
  JOIN petugas p          ON p.id = t.petugas_id
  JOIN users u            ON u.id = s.supervisor_id
  LEFT JOIN users uc      ON uc.id = t.ditutup_oleh
  LEFT JOIN petugas pl    ON pl.id = t.lapor_petugas_id`;

// Laporan perbaikan dari petugas CS
const KOLOM_LAPOR = `pl.nama AS lapor_petugas, t.lapor_catatan, t.lapor_pada`;
const batasLapor = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  message: { message: 'Terlalu banyak permintaan, coba lagi sebentar' },
});

/* ============ DAFTAR (publik) ============ */
const listSchema = z.object({
  status: z.enum(['OPEN', 'PROSES', 'SELESAI']).optional(),
  terlambat: z.enum(['1']).optional(),
  area_id: idOpsional,
  petugas_id: idOpsional,
  dari: tanggal.optional(),
  sampai: tanggal.optional(),
  ...paging,
});

router.get('/', asyncHandler(async (req, res) => {
  const f = listSchema.parse(req.query);
  const where = ['1 = 1'];
  const params = {};

  if (f.status)     { where.push('t.status = @status');     params.status = f.status; }
  if (f.area_id)    { where.push('t.area_id = @areaId');    params.areaId = f.area_id; }
  if (f.petugas_id) { where.push('t.petugas_id = @petugasId'); params.petugasId = f.petugas_id; }
  if (f.dari)   { where.push('s.tanggal >= @dari');   params.dari   = { type: sql.VarChar(10), value: f.dari }; }
  if (f.sampai) { where.push('s.tanggal <= @sampai'); params.sampai = { type: sql.VarChar(10), value: f.sampai }; }
  if (f.terlambat) where.push(`t.status <> 'SELESAI' AND t.batas_waktu IS NOT NULL AND t.batas_waktu < SYSDATETIME()`);
  const W = `WHERE ${where.join(' AND ')}`;

  const [rk] = await query(
    `SELECT COUNT(*) AS jumlah,
            ISNULL(SUM(CASE WHEN t.status = 'OPEN'    THEN 1 ELSE 0 END), 0) AS open_,
            ISNULL(SUM(CASE WHEN t.status = 'PROSES'  THEN 1 ELSE 0 END), 0) AS proses,
            ISNULL(SUM(CASE WHEN t.status = 'SELESAI' THEN 1 ELSE 0 END), 0) AS selesai
     ${FROM_SQL} ${W}`, params);

  const data = await query(
    `SELECT CAST(t.id AS INT) AS id, t.status, t.uraian_temuan, t.batas_waktu, t.created_at, t.ditutup_pada,
            d.nama_indikator, d.label_opsi, a.id AS area_id, a.nama_area, p.nama AS petugas,
            CAST(s.id AS INT) AS supervisi_id, s.waktu_supervisi, u.nama_lengkap AS checker,
            uc.nama_lengkap AS ditutup_oleh, ta.id AS tipe_area_id, ta.kode AS tipe_kode, ta.nama AS tipe_area,
            ${KOLOM_LAPOR},
            CASE WHEN t.status <> 'SELESAI' AND t.batas_waktu < SYSDATETIME() THEN 1 ELSE 0 END AS terlambat
     ${FROM_SQL} ${W}
     ORDER BY CASE t.status WHEN 'OPEN' THEN 0 WHEN 'PROSES' THEN 1 ELSE 2 END, t.created_at DESC
     OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    { ...params, offset: (f.page - 1) * f.limit, limit: f.limit });

  res.json({
    data,
    ringkasan: { jumlah: rk.jumlah, open: rk.open_, proses: rk.proses, selesai: rk.selesai },
    page: f.page, limit: f.limit, total: rk.jumlah, total_halaman: Math.ceil(rk.jumlah / f.limit),
  });
}));

/* ============ DAFTAR UNTUK PORTAL CS (dikelompokkan per area di klien) ============ */
// status BELUM = OPEN + PROSES; SELESAI = ditutup 14 hari terakhir
router.get('/cs', asyncHandler(async (req, res) => {
  const f = z.object({ status: z.enum(['BELUM', 'SELESAI']).default('BELUM') }).parse(req.query);
  const where = f.status === 'BELUM'
    ? `t.status <> 'SELESAI'`
    : `t.status = 'SELESAI' AND t.ditutup_pada >= DATEADD(DAY, -14, SYSDATETIME())`;
  res.json(await query(
    `SELECT TOP 500 CAST(t.id AS INT) AS id, t.status, t.uraian_temuan, t.batas_waktu, t.created_at, t.ditutup_pada,
            t.catatan_penyelesaian, d.nama_indikator, d.label_opsi, d.catatan AS catatan_indikator,
            a.id AS area_id, a.nama_area, a.kode_area, ta.id AS tipe_area_id, ta.kode AS tipe_kode, ta.nama AS tipe_area,
            p.nama AS petugas, u.nama_lengkap AS checker, s.waktu_supervisi, ${KOLOM_LAPOR},
            CASE WHEN t.status <> 'SELESAI' AND t.batas_waktu < SYSDATETIME() THEN 1 ELSE 0 END AS terlambat
     ${FROM_SQL} WHERE ${where}
     ORDER BY a.nama_area, CASE t.status WHEN 'OPEN' THEN 0 WHEN 'PROSES' THEN 1 ELSE 2 END, t.created_at DESC`));
}));

/* ============ DETAIL (publik) ============ */
router.get('/:id', asyncHandler(async (req, res) => {
  const { id } = idParam.parse(req.params);

  const [t] = await query(
    `SELECT CAST(t.id AS INT) AS id, t.status, t.uraian_temuan, t.batas_waktu,
            t.catatan_penyelesaian, t.created_at, t.ditutup_pada,
            d.nama_indikator, d.label_opsi, d.catatan AS catatan_indikator,
            a.id AS area_id, a.nama_area, p.nama AS petugas,
            CAST(s.id AS INT) AS supervisi_id, s.waktu_supervisi,
            u.nama_lengkap AS checker, uc.nama_lengkap AS ditutup_oleh,
            ta.nama AS tipe_area, ${KOLOM_LAPOR}
     ${FROM_SQL} WHERE t.id = @id`, { id });
  if (!t) throw new HttpError(404, 'Tindak lanjut tidak ditemukan');

  // Foto "sebelum" = foto bukti supervisi asalnya
  const sebelum = await query(
    `SELECT f.file_path FROM supervisi_foto f WHERE f.supervisi_id = @svId ORDER BY f.id`,
    { svId: t.supervisi_id });
  const sesudah = await query(
    `SELECT file_path FROM tindak_lanjut_foto
     WHERE tindak_lanjut_id = @id AND jenis = 'SESUDAH' ORDER BY id`, { id });

  res.json({
    ...t,
    foto_sebelum: sebelum.map((f) => fotoUrl(f.file_path)),
    foto_sesudah: sesudah.map((f) => fotoUrl(f.file_path)),
  });
}));

/* ============ LAPOR SUDAH DIPERBAIKI (petugas CS, tanpa login) ============ */
// Status menjadi PROSES; checker yang menutup (SELESAI) setelah verifikasi.
const laporSchema = z.object({
  petugas_id: z.coerce.number().int().positive(),
  catatan: z.string().trim().max(500).nullish(),
});

router.post('/:id/lapor', batasLapor, upload.array('foto', MAX_FOTO), asyncHandler(async (req, res) => {
  const { id } = idParam.parse(req.params);
  const body = parseJson(req.body.payload, laporSchema);
  if (!req.files?.length) throw new HttpError(400, 'Foto sesudah diperbaiki wajib minimal 1');

  const saved = await saveImages(req.files);
  try {
    await withTransaction(async (run) => {
      const [p] = await run(`SELECT id FROM petugas WHERE id = @id AND is_active = 1`, { id: body.petugas_id });
      if (!p) throw new HttpError(400, 'Petugas tidak ditemukan atau nonaktif');

      const [tl] = await run(
        `SELECT t.id, t.status FROM tindak_lanjut t WITH (UPDLOCK, ROWLOCK)
         JOIN supervisi_detail d ON d.id = t.supervisi_detail_id
         JOIN supervisi s ON s.id = d.supervisi_id AND s.is_deleted = 0
         WHERE t.id = @id`, { id });
      if (!tl) throw new HttpError(404, 'Tindak lanjut tidak ditemukan');
      if (tl.status === 'SELESAI') throw new HttpError(409, 'Temuan ini sudah ditutup checker');

      for (const f of saved) {
        await run(
          `INSERT INTO tindak_lanjut_foto(tindak_lanjut_id, jenis, file_path) VALUES (@id, 'SESUDAH', @path)`,
          { id, path: f.path });
      }
      await run(
        `UPDATE tindak_lanjut
         SET status = 'PROSES', lapor_petugas_id = @petugasId,
             lapor_catatan = @catatan, lapor_pada = SYSDATETIME()
         WHERE id = @id`,
        { id, petugasId: body.petugas_id, catatan: body.catatan || null });
    });
    res.json({ id, status: 'PROSES' });
  } catch (e) {
    await removeFiles(saved);
    throw e;
  }
}));

/* ============ UPDATE / TUTUP (khusus supervisor & admin) ============ */
const updateSchema = z.object({
  status: z.enum(['PROSES', 'SELESAI']).optional(),
  catatan_penyelesaian: z.string().trim().max(500).optional(),
  batas_waktu: z.coerce.date().optional(),
});

router.patch('/:id',
  authenticate, requireRole('SUPERVISOR', 'ADMIN'),
  upload.array('foto', MAX_FOTO),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const body = updateSchema.parse({ ...req.body });
    const saved = await saveImages(req.files);

    try {
      const hasil = await withTransaction(async (run) => {
        const [tl] = await run(
          `SELECT t.id, t.status
           FROM tindak_lanjut t
           JOIN supervisi_detail d ON d.id = t.supervisi_detail_id
           JOIN supervisi s ON s.id = d.supervisi_id AND s.is_deleted = 0
           WHERE t.id = @id`, { id });
        if (!tl) throw new HttpError(404, 'Tindak lanjut tidak ditemukan');
        if (tl.status === 'SELESAI') throw new HttpError(409, 'Tindak lanjut sudah ditutup');

        for (const f of saved) {
          await run(
            `INSERT INTO tindak_lanjut_foto(tindak_lanjut_id, jenis, file_path) VALUES (@id, 'SESUDAH', @path)`,
            { id, path: f.path });
        }

        const tutup = body.status === 'SELESAI';
        if (tutup) {
          const [{ n }] = await run(
            `SELECT COUNT(*) AS n FROM tindak_lanjut_foto WHERE tindak_lanjut_id = @id AND jenis = 'SESUDAH'`, { id });
          if (n < 1) throw new HttpError(400, 'Foto sesudah perbaikan wajib diunggah untuk menutup temuan');
        }

        await run(
          `UPDATE tindak_lanjut
           SET status = COALESCE(@status, status),
               catatan_penyelesaian = COALESCE(@catatan, catatan_penyelesaian),
               batas_waktu = COALESCE(@batas, batas_waktu),
               ditutup_oleh = CASE WHEN @tutup = 1 THEN @userId ELSE ditutup_oleh END,
               ditutup_pada = CASE WHEN @tutup = 1 THEN SYSDATETIME() ELSE ditutup_pada END
           WHERE id = @id`,
          {
            id, status: body.status ?? null, catatan: body.catatan_penyelesaian ?? null,
            batas: { type: sql.DateTime2, value: body.batas_waktu ?? null },
            tutup: tutup ? 1 : 0, userId: req.user.id,
          });

        const [baru] = await run(`SELECT status FROM tindak_lanjut WHERE id = @id`, { id });
        return { id, status: baru.status };
      });
      res.json(hasil);
    } catch (e) {
      await removeFiles(saved);
      throw e;
    }
  }));

export default router;