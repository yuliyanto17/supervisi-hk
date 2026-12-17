import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction, sql } from '../../config/db.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { upload, MAX_FOTO } from '../../middlewares/upload.js';
import { saveImages, removeFiles, fotoUrl } from '../../utils/image.js';
import { asyncHandler, HttpError } from '../../utils/http.js';
import { tanggal, idOpsional, idParam, paging, escapeLike } from '../../utils/validasi.js';
import {
  createSchema, updateSchema, parseJson, clientIp, bolehKelola, validasiReferensi,
  hitungPenilaian, kategoriDari, buatTindakLanjut, cekKebersihan, tautkanKebersihan, updateUraianTindakLanjut, hapusTindakLanjutOpen,
} from './supervisi.service.js';
import ExcelJS from 'exceljs';

const router = Router();
const input = [authenticate, requireRole('SUPERVISOR', 'ADMIN')];

/* ============ SIMPAN ============ */
router.post('/', ...input, upload.array('foto', MAX_FOTO), asyncHandler(async (req, res) => {
  const body = parseJson(req.body.payload, createSchema);
  if (!req.files?.length) throw new HttpError(400, 'Foto wajib diunggah minimal 1');

  const saved = await saveImages(req.files);
  try {
    const hasil = await withTransaction(async (run) => {
      const [area] = await run(
        `SELECT a.id, t.template_id
         FROM area a JOIN tipe_area t ON t.id = a.tipe_area_id
         WHERE a.id = @id AND a.is_active = 1`, { id: body.area_id });
      if (!area) throw new HttpError(404, 'Area tidak ditemukan atau nonaktif');

      // Selasar/Toilet: ceklis tetap. Penunjang: ikut pilihan supervisor.
      const templateId = area.template_id ?? body.template_id;
      if (!templateId) throw new HttpError(400, 'Pilih jenis ceklis untuk area Penunjang');
      const [tpl] = await run(`SELECT id FROM template_ceklis WHERE id = @id`, { id: templateId });
      if (!tpl) throw new HttpError(400, 'Jenis ceklis tidak valid');

      await validasiReferensi(run, body);
      if (body.kebersihan_id) await cekKebersihan(run, body.kebersihan_id, area.id);
      const nilai = await hitungPenilaian(run, templateId, body.detail);

      const [sv] = await run(
        `INSERT INTO supervisi(area_id, petugas_id, supervisor_id, shift_id, template_id,
                               total_skor, jumlah_temuan, catatan, ip_address)
         OUTPUT INSERTED.id
         VALUES (@areaId, @petugasId, @supervisorId, @shiftId, @templateId,
                 @skor, @temuan, @catatan, @ip)`,
        {
          areaId: area.id, petugasId: body.petugas_id, supervisorId: req.user.id,
          shiftId: body.shift_id, templateId, skor: nilai.total_skor,
          temuan: nilai.jumlah_temuan, catatan: body.catatan || null, ip: clientIp(req),
        });

      for (const r of nilai.baris) {
        const [d] = await run(
          `INSERT INTO supervisi_detail(supervisi_id, indikator_id, nama_indikator, bobot,
                                        opsi_id, label_opsi, skor, is_temuan, catatan)
           OUTPUT INSERTED.id
           VALUES (@svId, @indikatorId, @nama, @bobot, @opsiId, @label, @skor, @isTemuan, @catatan)`,
          {
            svId: sv.id, indikatorId: r.indikator_id, nama: r.nama_indikator, bobot: r.bobot,
            opsiId: r.opsi_id, label: r.label_opsi, skor: r.skor, isTemuan: r.is_temuan, catatan: r.catatan,
          });
        if (r.is_temuan) {
          await buatTindakLanjut(run, { detailId: d.id, areaId: area.id, petugasId: body.petugas_id, row: r });
        }
      }

      for (const f of saved) {
        await run(
          `INSERT INTO supervisi_foto(supervisi_id, file_path, ukuran_kb) VALUES (@svId, @path, @kb)`,
          { svId: sv.id, path: f.path, kb: f.ukuran_kb });
      }
      if (body.kebersihan_id) await tautkanKebersihan(run, body.kebersihan_id, sv.id);

      return {
        id: Number(sv.id), total_skor: nilai.total_skor, jumlah_temuan: nilai.jumlah_temuan,
        kategori: await kategoriDari(run, nilai.total_skor),
      };
    });
    res.status(201).json(hasil);
  } catch (e) {
    await removeFiles(saved);
    throw e;
  }
}));

/* ============ FILTER BERSAMA (daftar, tren, export) ============ */
const filterSchema = z.object({
  dari: tanggal.optional(),
  sampai: tanggal.optional(),
  area_id: idOpsional,
  petugas_id: idOpsional,
  shift_id: idOpsional,
  tipe_area_id: idOpsional,
  checker_id: idOpsional,
  kategori_id: idOpsional,
  ada_temuan: z.enum(['0', '1']).optional(),
  status_tl: z.enum(['OPEN', 'PROSES', 'SELESAI']).optional(),
  q: z.string().trim().max(100).optional(),
});
const listSchema = filterSchema.extend(paging);

const FROM_SQL = `
  FROM supervisi s
  JOIN area a       ON a.id  = s.area_id
  JOIN tipe_area ta ON ta.id = a.tipe_area_id
  JOIN petugas p    ON p.id  = s.petugas_id
  JOIN users u      ON u.id  = s.supervisor_id
  JOIN shift sh     ON sh.id = s.shift_id`;

const JOIN_EXTRA = `
  LEFT JOIN template_ceklis tpl ON tpl.id = s.template_id
  OUTER APPLY (SELECT TOP 1 k.nama, k.warna FROM kategori_skor k
               WHERE s.total_skor >= k.batas_min ORDER BY k.batas_min DESC) kat
  OUTER APPLY (SELECT COUNT(*) AS total,
                      SUM(CASE WHEN t.status <> 'SELESAI' THEN 1 ELSE 0 END) AS belum_selesai
               FROM supervisi_detail d
               JOIN tindak_lanjut t ON t.supervisi_detail_id = d.id
               WHERE d.supervisi_id = s.id) tl`;

async function bangunFilter(f) {
  const where = ['s.is_deleted = 0'];
  const params = {};

  if (f.dari)   { where.push('s.tanggal >= @dari');   params.dari   = { type: sql.VarChar(10), value: f.dari }; }
  if (f.sampai) { where.push('s.tanggal <= @sampai'); params.sampai = { type: sql.VarChar(10), value: f.sampai }; }
  if (f.area_id)      { where.push('s.area_id = @areaId');          params.areaId = f.area_id; }
  if (f.petugas_id)   { where.push('s.petugas_id = @petugasId');    params.petugasId = f.petugas_id; }
  if (f.shift_id)     { where.push('s.shift_id = @shiftId');        params.shiftId = f.shift_id; }
  if (f.tipe_area_id) { where.push('a.tipe_area_id = @tipeAreaId'); params.tipeAreaId = f.tipe_area_id; }
  if (f.checker_id)   { where.push('s.supervisor_id = @checkerId'); params.checkerId = f.checker_id; }
  if (f.ada_temuan === '1') where.push('s.jumlah_temuan > 0');
  if (f.ada_temuan === '0') where.push('s.jumlah_temuan = 0');
  if (f.status_tl) {
    where.push(`EXISTS (SELECT 1 FROM supervisi_detail d
                        JOIN tindak_lanjut t ON t.supervisi_detail_id = d.id
                        WHERE d.supervisi_id = s.id AND t.status = @statusTl)`);
    params.statusTl = f.status_tl;
  }
  if (f.q) {
    where.push(`(a.nama_area LIKE @q OR p.nama LIKE @q OR u.nama_lengkap LIKE @q OR s.catatan LIKE @q)`);
    params.q = `%${escapeLike(f.q)}%`;
  }
  if (f.kategori_id) {
    const ks = await query(`SELECT id, batas_min FROM kategori_skor ORDER BY batas_min DESC`);
    const i = ks.findIndex((k) => k.id === f.kategori_id);
    if (i === -1) throw new HttpError(400, 'Kategori tidak dikenal');
    where.push('s.total_skor >= @skorMin');
    params.skorMin = ks[i].batas_min;
    if (i > 0) { where.push('s.total_skor < @skorMax'); params.skorMax = ks[i - 1].batas_min; }
  }
  return { W: `WHERE ${where.join(' AND ')}`, params };
}

/* ============ DAFTAR (publik) ============ */
router.get('/', asyncHandler(async (req, res) => {
  const f = listSchema.parse(req.query);
  const { W, params } = await bangunFilter(f);

  const [ringkasan] = await query(
    `SELECT COUNT(*) AS jumlah,
            ISNULL(CAST(AVG(s.total_skor) AS DECIMAL(5,2)), 0) AS rata_skor,
            ISNULL(SUM(s.jumlah_temuan), 0) AS total_temuan
     ${FROM_SQL} ${W}`, params);

  const data = await query(
    `SELECT CAST(s.id AS INT) AS id, s.waktu_supervisi,
            CONVERT(VARCHAR(10), s.tanggal, 23) AS tanggal,
            sh.nama AS shift, a.id AS area_id, a.nama_area, ta.nama AS tipe_area,
            tpl.nama AS ceklis, p.id AS petugas_id, p.nama AS petugas,
            u.nama_lengkap AS checker, s.total_skor,
            kat.nama AS kategori, kat.warna AS kategori_warna, s.jumlah_temuan,
            ISNULL(tl.total, 0) AS tl_total, ISNULL(tl.belum_selesai, 0) AS tl_belum_selesai
     ${FROM_SQL} ${JOIN_EXTRA} ${W}
     ORDER BY s.waktu_supervisi DESC, s.id DESC
     OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    { ...params, offset: (f.page - 1) * f.limit, limit: f.limit });

  res.json({
    data, ringkasan, page: f.page, limit: f.limit,
    total: ringkasan.jumlah, total_halaman: Math.ceil(ringkasan.jumlah / f.limit),
  });
}));

/* ============ TREN: rata-rata skor per hari ============ */
router.get('/tren', asyncHandler(async (req, res) => {
  const f = filterSchema.parse(req.query);
  const { W, params } = await bangunFilter(f);
  res.json(await query(
    `SELECT CONVERT(VARCHAR(10), s.tanggal, 23) AS tanggal, COUNT(*) AS jumlah,
            CAST(AVG(s.total_skor) AS DECIMAL(5,2)) AS rata_skor
     ${FROM_SQL} ${W}
     GROUP BY s.tanggal ORDER BY s.tanggal`, params));
}));

/* ============ INDIKATOR PALING SERING BERMASALAH ============ */
router.get('/indikator-temuan', asyncHandler(async (req, res) => {
  const f = filterSchema.parse(req.query);
  const { W, params } = await bangunFilter(f);
  res.json(await query(
    `SELECT TOP 8 d.nama_indikator AS nama, COUNT(*) AS jumlah
     ${FROM_SQL}
     JOIN supervisi_detail d ON d.supervisi_id = s.id AND d.is_temuan = 1
     ${W}
     GROUP BY d.nama_indikator
     ORDER BY COUNT(*) DESC, d.nama_indikator`, params));
}));

/* ============ EXPORT EXCEL (mengikuti filter) ============ */
function buatSheet(wb, nama, kolom, baris) {
  const ws = wb.addWorksheet(nama, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = kolom;
  baris.forEach((b, i) => ws.addRow({ no: i + 1, ...b }));
  const h = ws.getRow(1);
  h.height = 22;
  h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  h.alignment = { vertical: 'middle' };
  h.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D9488' } };
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: kolom.length } };
}

router.get('/export', asyncHandler(async (req, res) => {
  const f = filterSchema.parse(req.query);
  const { W, params } = await bangunFilter(f);

  const ringkas = await query(
    `SELECT TOP (5000)
            CONVERT(VARCHAR(10), s.tanggal, 23) AS tanggal,
            CONVERT(VARCHAR(5), s.waktu_supervisi, 108) AS jam,
            sh.nama AS shift, a.kode_area, a.nama_area, ta.nama AS tipe_area, tpl.nama AS ceklis,
            p.nama AS petugas, u.nama_lengkap AS checker, s.total_skor, kat.nama AS kategori,
            s.jumlah_temuan,
            CASE WHEN ISNULL(tl.total, 0) = 0 THEN '-'
                 WHEN tl.belum_selesai > 0 THEN CONCAT(tl.belum_selesai, ' belum selesai')
                 ELSE 'Selesai' END AS status_tl,
            s.catatan
     ${FROM_SQL} ${JOIN_EXTRA} ${W}
     ORDER BY s.waktu_supervisi DESC, s.id DESC`, params);

  const detail = await query(
    `SELECT TOP (20000)
            CONVERT(VARCHAR(10), s.tanggal, 23) AS tanggal,
            CONVERT(VARCHAR(5), s.waktu_supervisi, 108) AS jam,
            sh.nama AS shift, a.nama_area, p.nama AS petugas, u.nama_lengkap AS checker,
            d.nama_indikator AS indikator, ISNULL(d.label_opsi, 'Tidak ada') AS hasil, d.skor,
            CASE WHEN d.is_temuan = 1 THEN 'Ya' ELSE 'Tidak' END AS temuan,
            d.catatan, ISNULL(t.status, '') AS status_tl
     ${FROM_SQL}
     JOIN supervisi_detail d ON d.supervisi_id = s.id
     LEFT JOIN tindak_lanjut t ON t.supervisi_detail_id = d.id
     ${W}
     ORDER BY s.waktu_supervisi DESC, s.id DESC, d.id`, params);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Supervisi Kebersihan';

  buatSheet(wb, 'Supervisi', [
    { header: 'No', key: 'no', width: 6 },
    { header: 'Tanggal', key: 'tanggal', width: 12 },
    { header: 'Jam', key: 'jam', width: 8 },
    { header: 'Shift', key: 'shift', width: 9 },
    { header: 'Kode Area', key: 'kode_area', width: 12 },
    { header: 'Area', key: 'nama_area', width: 34 },
    { header: 'Tipe', key: 'tipe_area', width: 12 },
    { header: 'Ceklis', key: 'ceklis', width: 14 },
    { header: 'Petugas', key: 'petugas', width: 24 },
    { header: 'Checker', key: 'checker', width: 18 },
    { header: 'Skor', key: 'total_skor', width: 8 },
    { header: 'Kategori', key: 'kategori', width: 10 },
    { header: 'Temuan', key: 'jumlah_temuan', width: 9 },
    { header: 'Tindak Lanjut', key: 'status_tl', width: 18 },
    { header: 'Catatan', key: 'catatan', width: 40 },
  ], ringkas);

  buatSheet(wb, 'Detail Indikator', [
    { header: 'No', key: 'no', width: 6 },
    { header: 'Tanggal', key: 'tanggal', width: 12 },
    { header: 'Jam', key: 'jam', width: 8 },
    { header: 'Shift', key: 'shift', width: 9 },
    { header: 'Area', key: 'nama_area', width: 34 },
    { header: 'Petugas', key: 'petugas', width: 24 },
    { header: 'Checker', key: 'checker', width: 18 },
    { header: 'Indikator', key: 'indikator', width: 22 },
    { header: 'Hasil', key: 'hasil', width: 12 },
    { header: 'Skor', key: 'skor', width: 8 },
    { header: 'Temuan', key: 'temuan', width: 9 },
    { header: 'Status TL', key: 'status_tl', width: 11 },
    { header: 'Catatan', key: 'catatan', width: 40 },
  ], detail);

  const stamp = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="supervisi-${stamp}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}));

/* ============ DETAIL (publik) ============ */
router.get('/:id', asyncHandler(async (req, res) => {
  const { id } = idParam.parse(req.params);

  const [h] = await query(
    `SELECT CAST(s.id AS INT) AS id, s.waktu_supervisi, CONVERT(VARCHAR(10), s.tanggal, 23) AS tanggal,
            s.total_skor, s.jumlah_temuan, s.catatan, s.supervisor_id,
            sh.nama AS shift, a.id AS area_id, a.nama_area, a.kode_area, ta.nama AS tipe_area,
            tpl.id AS template_id, tpl.nama AS ceklis,
            p.id AS petugas_id, p.nama AS petugas, u.nama_lengkap AS checker,
            kat.nama AS kategori, kat.warna AS kategori_warna,
            (SELECT TOP 1 CAST(kc.id AS INT) FROM kebersihan_cs kc
             WHERE kc.supervisi_id = s.id AND kc.is_deleted = 0) AS kebersihan_id
     ${FROM_SQL}
     LEFT JOIN template_ceklis tpl ON tpl.id = s.template_id
     OUTER APPLY (SELECT TOP 1 k.nama, k.warna FROM kategori_skor k
                  WHERE s.total_skor >= k.batas_min ORDER BY k.batas_min DESC) kat
     WHERE s.id = @id AND s.is_deleted = 0`, { id });
  if (!h) throw new HttpError(404, 'Data supervisi tidak ditemukan');

  const detail = await query(
    `SELECT CAST(d.id AS INT) AS id, d.indikator_id, d.nama_indikator, d.bobot, d.opsi_id,
            d.label_opsi, d.skor, d.is_temuan, d.catatan,
            CAST(t.id AS INT) AS tl_id, t.status AS tl_status
     FROM supervisi_detail d
     LEFT JOIN tindak_lanjut t ON t.supervisi_detail_id = d.id
     WHERE d.supervisi_id = @id ORDER BY d.id`, { id });

  const foto = await query(
    `SELECT CAST(id AS INT) AS id, file_path FROM supervisi_foto WHERE supervisi_id = @id ORDER BY id`, { id });

  res.json({
    ...h, detail,
    foto: foto.map((f) => ({ id: f.id, url: fotoUrl(f.file_path) })),
  });
}));

/* ============ EDIT ============ */
router.put('/:id', ...input, upload.array('foto', MAX_FOTO), asyncHandler(async (req, res) => {
  const { id } = idParam.parse(req.params);
  const body = parseJson(req.body.payload, updateSchema);
  const baru = await saveImages(req.files);
  let fileDihapus = [];

  try {
    const hasil = await withTransaction(async (run) => {
      const [sv] = await run(
        `SELECT id, area_id, template_id, supervisor_id
         FROM supervisi WHERE id = @id AND is_deleted = 0`, { id });
      if (!sv) throw new HttpError(404, 'Data supervisi tidak ditemukan');
      bolehKelola(req.user, sv);
      if (!sv.template_id) throw new HttpError(409, 'Data lama tanpa jenis ceklis tidak dapat diedit');

      await validasiReferensi(run, body);
      const nilai = await hitungPenilaian(run, sv.template_id, body.detail);

      // --- foto ---
      const fotoLama = await run(`SELECT id, file_path FROM supervisi_foto WHERE supervisi_id = @id`, { id });
      const hapus = fotoLama.filter((f) => body.hapus_foto_ids.includes(Number(f.id)));
      const sisa = fotoLama.length - hapus.length + baru.length;
      if (sisa < 1) throw new HttpError(400, 'Foto wajib minimal 1');
      if (sisa > MAX_FOTO) throw new HttpError(400, `Maksimal ${MAX_FOTO} foto`);
      for (const f of hapus) await run(`DELETE FROM supervisi_foto WHERE id = @id`, { id: f.id });
      for (const f of baru) {
        await run(`INSERT INTO supervisi_foto(supervisi_id, file_path, ukuran_kb) VALUES (@id, @path, @kb)`,
          { id, path: f.path, kb: f.ukuran_kb });
      }
      fileDihapus = hapus.map((f) => f.file_path);

      // --- detail + sinkron tindak lanjut ---
      const lama = await run(
        `SELECT d.id, d.indikator_id, t.id AS tl_id, t.status AS tl_status
         FROM supervisi_detail d
         LEFT JOIN tindak_lanjut t ON t.supervisi_detail_id = d.id
         WHERE d.supervisi_id = @id`, { id });
      const lamaMap = new Map(lama.map((d) => [d.indikator_id, d]));

      for (const r of nilai.baris) {
        const ada = lamaMap.get(r.indikator_id);
        const p = {
          nama: r.nama_indikator, bobot: r.bobot, opsiId: r.opsi_id, label: r.label_opsi,
          skor: r.skor, isTemuan: r.is_temuan, catatan: r.catatan,
        };
        let detailId;
        if (ada) {
          detailId = ada.id;
          await run(
            `UPDATE supervisi_detail
             SET nama_indikator=@nama, bobot=@bobot, opsi_id=@opsiId, label_opsi=@label,
                 skor=@skor, is_temuan=@isTemuan, catatan=@catatan
             WHERE id = @did`, { ...p, did: ada.id });
        } else {
          const [d] = await run(
            `INSERT INTO supervisi_detail(supervisi_id, indikator_id, nama_indikator, bobot,
                                          opsi_id, label_opsi, skor, is_temuan, catatan)
             OUTPUT INSERTED.id
             VALUES (@svId, @indikatorId, @nama, @bobot, @opsiId, @label, @skor, @isTemuan, @catatan)`,
            { ...p, svId: id, indikatorId: r.indikator_id });
          detailId = d.id;
        }

        if (r.is_temuan && !ada?.tl_id) {
          await buatTindakLanjut(run, { detailId, areaId: sv.area_id, petugasId: body.petugas_id, row: r });
        } else if (r.is_temuan && ada?.tl_status === 'OPEN') {
          await updateUraianTindakLanjut(run, { tlId: ada.tl_id, row: r });
        } else if (!r.is_temuan && ada?.tl_id && ada.tl_status === 'OPEN') {
          await hapusTindakLanjutOpen(run, ada.tl_id);   // temuan dikoreksi, bukan temuan lagi
        }
      }

      // petugas berubah -> ikut diperbarui di temuan yang belum selesai
      await run(
        `UPDATE t SET t.petugas_id = @petugasId
         FROM tindak_lanjut t JOIN supervisi_detail d ON d.id = t.supervisi_detail_id
         WHERE d.supervisi_id = @id AND t.status <> 'SELESAI'`, { id, petugasId: body.petugas_id });

      await run(
        `UPDATE supervisi
         SET petugas_id=@petugasId, shift_id=@shiftId, total_skor=@skor, jumlah_temuan=@temuan,
             catatan=@catatan, updated_at=SYSDATETIME()
         WHERE id = @id`,
        {
          id, petugasId: body.petugas_id, shiftId: body.shift_id, skor: nilai.total_skor,
          temuan: nilai.jumlah_temuan, catatan: body.catatan || null,
        });

      return {
        id, total_skor: nilai.total_skor, jumlah_temuan: nilai.jumlah_temuan,
        kategori: await kategoriDari(run, nilai.total_skor),
      };
    });

    await removeFiles(fileDihapus);
    res.json(hasil);
  } catch (e) {
    await removeFiles(baru);
    throw e;
  }
}));

/* ============ HAPUS (soft delete) ============ */
router.delete('/:id', ...input, asyncHandler(async (req, res) => {
  const { id } = idParam.parse(req.params);
  const [sv] = await query(`SELECT id, supervisor_id FROM supervisi WHERE id = @id AND is_deleted = 0`, { id });
  if (!sv) throw new HttpError(404, 'Data supervisi tidak ditemukan');
  bolehKelola(req.user, sv);
  await query(`UPDATE supervisi SET is_deleted = 1, updated_at = SYSDATETIME() WHERE id = @id`, { id });
  res.json({ message: 'Supervisi dihapus' });
}));

export default router;