import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { upload, uploadSebelumSesudah, MAX_FOTO } from '../../middlewares/upload.js';
import { saveImages, removeFiles, fotoUrl } from '../../utils/image.js';
import { asyncHandler, HttpError } from '../../utils/http.js';
import { tanggal, idOpsional, idParam, paging, escapeLike } from '../../utils/validasi.js';
import { parseJson, clientIp } from '../supervisi/supervisi.service.js';
import {
  MENU, mulaiSchema, selesaiSchema, tentukanLokasi, tentukanPelaksana,
  LOKASI_SQL, FROM_SQL, PETUGAS_SQL, FILTER_PETUGAS_SQL, AREA_CEK_SQL, SUPERVISI_CEK_SQL,
} from './kebersihan.service.js';

// Input kebersihan oleh petugas CS. Tanpa login: petugas memilih namanya sendiri.
const router = Router();
const batasInput = rateLimit({
  windowMs: 60 * 1000,
  limit: 120, // di belakang proxy semua HP bisa terlihat dari IP yang sama
  message: { message: 'Terlalu banyak permintaan, coba lagi sebentar' },
});

const KOLOM_LIST = `
  CAST(k.id AS INT) AS id, k.menu, k.status, k.jenis_pembersihan,
  k.kode_bangsal, k.nama_bangsal, k.kode_ruang, k.nama_ruang, k.area_id,
  ${LOKASI_SQL} AS lokasi,
  COALESCE(k.nama_project, ${LOKASI_SQL}) AS judul, k.nama_project,
  p.id AS petugas_id, ${PETUGAS_SQL} AS petugas,
  k.checker_id, u.nama_lengkap AS checker,
  k.waktu_mulai, k.waktu_selesai, CONVERT(VARCHAR(10), k.tanggal, 23) AS tanggal,
  DATEDIFF(MINUTE, k.waktu_mulai, k.waktu_selesai) AS durasi_menit, k.catatan,
  ${AREA_CEK_SQL} AS area_cek_id, ${SUPERVISI_CEK_SQL} AS supervisi_cek_id`;

async function simpanFoto(run, kebersihanId, tahap, saved) {
  for (const f of saved) {
    await run(
      `INSERT INTO kebersihan_cs_foto (kebersihan_id, tahap, file_path, ukuran_kb)
       VALUES (@kid, @tahap, @path, @kb)`,
      { kid: kebersihanId, tahap, path: f.path, kb: f.ukuran_kb });
  }
}

/* ============ TAHAP 1: MULAI (foto sebelum) ============ */
// PROJECT boleh langsung status SELESAI: foto sesudah dikirim bersamaan di field 'foto_sesudah'
router.post('/', batasInput, uploadSebelumSesudah, asyncHandler(async (req, res) => {
  const body = parseJson(req.body.payload, mulaiSchema);
  const fotoSebelum = req.files?.foto ?? [];
  const fotoSesudah = req.files?.foto_sesudah ?? [];
  if (!fotoSebelum.length) throw new HttpError(400, 'Foto sebelum dibersihkan wajib minimal 1');
  const langsungSelesai = body.menu === 'PROJECT' && body.status === 'SELESAI';
  if (langsungSelesai && !fotoSesudah.length) throw new HttpError(400, 'Status Done: foto sesudah wajib minimal 1');
  if (!langsungSelesai && fotoSesudah.length) throw new HttpError(400, 'Foto sesudah diunggah saat pekerjaan selesai');

  const saved = await saveImages(fotoSebelum);
  let savedSesudah = [];
  try {
    savedSesudah = await saveImages(fotoSesudah);
    const hasil = await withTransaction(async (run) => {
      const pel = await tentukanPelaksana(run, body);
      const lokasi = await tentukanLokasi(run, body);

      const [row] = await run(
        `INSERT INTO kebersihan_cs (menu, kode_bangsal, nama_bangsal, kode_ruang, nama_ruang, area_id,
                                    jenis_pembersihan, petugas_id, catatan, ip_address,
                                    nama_project, lokasi_teks, checker_id, status, waktu_selesai)
         OUTPUT CAST(INSERTED.id AS INT) AS id
         VALUES (@menu, @kodeBangsal, @namaBangsal, @kodeRuang, @namaRuang, @areaId,
                 @jenis, @petugasId, @catatan, @ip,
                 @namaProject, @lokasiTeks, @checkerId, @status,
                 CASE WHEN @status = 'SELESAI' THEN SYSDATETIME() END)`,
        {
          menu: body.menu, kodeBangsal: lokasi.kode_bangsal, namaBangsal: lokasi.nama_bangsal,
          kodeRuang: lokasi.kode_ruang, namaRuang: lokasi.nama_ruang, areaId: lokasi.area_id,
          jenis: lokasi.jenis_pembersihan, petugasId: pel.petugas[0],
          catatan: body.catatan || null, ip: clientIp(req),
          namaProject: pel.nama_project, lokasiTeks: pel.lokasi_teks, checkerId: pel.checker_id, status: pel.status,
        });
      if (body.menu === 'PROJECT') {
        for (const [i, pid] of pel.petugas.entries()) {
          await run(
            `INSERT INTO kebersihan_cs_petugas (kebersihan_id, petugas_id, urutan) VALUES (@kid, @pid, @urut)`,
            { kid: row.id, pid, urut: i + 1 });
        }
      }
      await simpanFoto(run, row.id, 'SEBELUM', saved);
      await simpanFoto(run, row.id, 'SESUDAH', savedSesudah);
      return { id: row.id, status: pel.status };
    });
    res.status(201).json(hasil);
  } catch (e) {
    await removeFiles([...saved, ...savedSesudah]);
    throw e;
  }
}));

/* ============ TAHAP 2: SELESAI (foto sesudah) ============ */
router.post('/:id/selesai', batasInput, upload.array('foto', MAX_FOTO), asyncHandler(async (req, res) => {
  const { id } = idParam.parse(req.params);
  const body = parseJson(req.body.payload || '{}', selesaiSchema);
  if (!req.files?.length) throw new HttpError(400, 'Foto sesudah dibersihkan wajib minimal 1');

  const saved = await saveImages(req.files);
  try {
    await withTransaction(async (run) => {
      // status dicek di WHERE agar dua kali kirim tidak menyelesaikan dua kali
      const [row] = await run(
        `UPDATE kebersihan_cs
         SET status = 'SELESAI', waktu_selesai = SYSDATETIME(), updated_at = SYSDATETIME(),
             catatan = COALESCE(@catatan, catatan)
         OUTPUT CAST(INSERTED.id AS INT) AS id
         WHERE id = @id AND status = 'PROSES' AND is_deleted = 0`,
        { id, catatan: body.catatan || null });
      if (!row) {
        const [ada] = await run(`SELECT status FROM kebersihan_cs WHERE id = @id AND is_deleted = 0`, { id });
        throw ada
          ? new HttpError(409, 'Pekerjaan ini sudah diselesaikan sebelumnya')
          : new HttpError(404, 'Data pembersihan tidak ditemukan');
      }
      await simpanFoto(run, id, 'SESUDAH', saved);
    });
    res.json({ id, status: 'SELESAI' });
  } catch (e) {
    await removeFiles(saved);
    throw e;
  }
}));

/* ============ DAFTAR PEKERJAAN BELUM SELESAI ============ */
router.get('/proses', asyncHandler(async (req, res) => {
  const { petugas_id } = z.object({ petugas_id: idOpsional }).parse(req.query);
  const where = [`k.status = 'PROSES'`, 'k.is_deleted = 0'];
  if (petugas_id) where.push(FILTER_PETUGAS_SQL);
  res.json(await query(
    `SELECT TOP 100 ${KOLOM_LIST} ${FROM_SQL}
     WHERE ${where.join(' AND ')} ORDER BY k.waktu_mulai DESC`,
    { petugasId: petugas_id }));
}));

/* ============ PERLU CROSS-CHECK (beranda supervisi) ============ */
// Pekerjaan CS yang selesai hari ini dan bisa dicek dengan ceklis supervisi.
// Project tidak ikut: lokasinya teks bebas, bukan area.
router.get('/perlu-cek', asyncHandler(async (req, res) => {
  const dasar = `k.is_deleted = 0 AND k.status = 'SELESAI' AND k.menu <> 'PROJECT'
                 AND k.tanggal = CAST(SYSDATETIME() AS DATE) AND ${AREA_CEK_SQL} IS NOT NULL`;
  const data = await query(
    `SELECT TOP 100 ${KOLOM_LIST} ${FROM_SQL}
     WHERE ${dasar} AND ${SUPERVISI_CEK_SQL} IS NULL
     ORDER BY k.waktu_selesai DESC`);
  const [{ sudah }] = await query(
    `SELECT COUNT(*) AS sudah ${FROM_SQL} WHERE ${dasar} AND ${SUPERVISI_CEK_SQL} IS NOT NULL`);
  res.json({ data, sudah_dicek: sudah });
}));

/* ============ DAFTAR (DASHBOARD) ============ */
const listSchema = z.object({
  dari: tanggal.optional(),
  sampai: tanggal.optional(),
  menu: z.enum(Object.keys(MENU)).optional(),
  status: z.enum(['PROSES', 'SELESAI']).optional(),
  petugas_id: idOpsional,
  area_id: idOpsional,
  q: z.string().trim().max(100).optional(),
  ...paging,
});

router.get('/', asyncHandler(async (req, res) => {
  const f = listSchema.parse(req.query);
  const where = ['k.is_deleted = 0'];
  const params = {};
  if (f.dari)       { where.push('k.tanggal >= @dari');       params.dari = f.dari; }
  if (f.sampai)     { where.push('k.tanggal <= @sampai');     params.sampai = f.sampai; }
  if (f.petugas_id) { where.push(FILTER_PETUGAS_SQL); params.petugasId = f.petugas_id; }
  if (f.area_id)    { where.push('k.area_id = @areaId');       params.areaId = f.area_id; }
  if (f.q) {
    where.push(`(${LOKASI_SQL} LIKE @q OR k.nama_project LIKE @q OR ${PETUGAS_SQL} LIKE @q
                OR u.nama_lengkap LIKE @q OR k.catatan LIKE @q)`);
    params.q = `%${escapeLike(f.q)}%`;
  }
  // ringkasan per menu dihitung sebelum filter menu/status agar chip tetap menunjukkan angka
  const whereDasar = where.join(' AND ');
  if (f.menu)   { where.push('k.menu = @menu');     params.menu = f.menu; }
  if (f.status) { where.push('k.status = @status'); params.status = f.status; }
  const whereSql = where.join(' AND ');

  const [{ total }] = await query(`SELECT COUNT(*) AS total ${FROM_SQL} WHERE ${whereSql}`, params);
  const data = await query(
    `SELECT ${KOLOM_LIST},
            (SELECT COUNT(*) FROM kebersihan_cs_foto x WHERE x.kebersihan_id = k.id) AS jumlah_foto
     ${FROM_SQL} WHERE ${whereSql}
     ORDER BY k.waktu_mulai DESC
     OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    { ...params, offset: (f.page - 1) * f.limit, limit: f.limit });

  const perMenu = await query(
    `SELECT k.menu, COUNT(*) AS jumlah,
            SUM(CASE WHEN k.status = 'SELESAI' THEN 1 ELSE 0 END) AS selesai
     ${FROM_SQL} WHERE ${whereDasar} GROUP BY k.menu`, params);
  const jumlah = perMenu.reduce((s, r) => s + r.jumlah, 0);
  const selesai = perMenu.reduce((s, r) => s + r.selesai, 0);

  res.json({
    data, total, page: f.page, total_halaman: Math.max(1, Math.ceil(total / f.limit)),
    ringkasan: {
      jumlah, selesai, proses: jumlah - selesai,
      per_menu: Object.fromEntries(perMenu.map((r) => [r.menu, { jumlah: r.jumlah, selesai: r.selesai }])),
    },
  });
}));

/* ============ DETAIL ============ */
router.get('/:id', asyncHandler(async (req, res) => {
  const { id } = idParam.parse(req.params);
  const [h] = await query(
    `SELECT ${KOLOM_LIST}, p.kode_petugas AS nip, ta.nama AS tipe_area
     ${FROM_SQL}
     LEFT JOIN tipe_area ta ON ta.id = a.tipe_area_id
     WHERE k.id = @id AND k.is_deleted = 0`, { id });
  if (!h) throw new HttpError(404, 'Data pembersihan tidak ditemukan');

  const tim = await query(
    `SELECT p.id, p.nama, p.kode_petugas AS nip FROM kebersihan_cs_petugas kp
     JOIN petugas p ON p.id = kp.petugas_id WHERE kp.kebersihan_id = @id ORDER BY kp.urutan`, { id });

  const foto = await query(
    `SELECT CAST(id AS INT) AS id, tahap, file_path FROM kebersihan_cs_foto
     WHERE kebersihan_id = @id ORDER BY id`, { id });
  const ke = (tahap) => foto.filter((f) => f.tahap === tahap).map((f) => ({ id: f.id, url: fotoUrl(f.file_path) }));
  res.json({ ...h, tim: tim.length ? tim : [{ id: h.petugas_id, nama: h.petugas, nip: h.nip }], foto_sebelum: ke('SEBELUM'), foto_sesudah: ke('SESUDAH') });
}));

/* ============ HAPUS (admin / supervisor) ============ */
router.delete('/:id', authenticate, requireRole('ADMIN', 'SUPERVISOR'), asyncHandler(async (req, res) => {
  const { id } = idParam.parse(req.params);
  const [row] = await query(
    `UPDATE kebersihan_cs SET is_deleted = 1, updated_at = SYSDATETIME()
     OUTPUT CAST(INSERTED.id AS INT) AS id
     WHERE id = @id AND is_deleted = 0`, { id });
  if (!row) throw new HttpError(404, 'Data pembersihan tidak ditemukan');
  res.json({ message: 'Data pembersihan dihapus' });
}));

export default router;
