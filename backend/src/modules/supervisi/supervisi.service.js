import { z } from 'zod';
import { HttpError } from '../../utils/http.js';

const id = z.coerce.number().int().positive();

export const jawabanSchema = z.object({
  indikator_id: id,
  opsi_id: id.nullable(),                    // null = "Tidak ada" (N/A)
  catatan: z.string().trim().max(255).nullish(),
});

const dasarSchema = z.object({
  petugas_id: id,
  shift_id: id,
  catatan: z.string().trim().max(500).nullish(),
  detail: z.array(jawabanSchema).min(1).max(50),
});

export const createSchema = dasarSchema.extend({
  area_id: id,
  template_id: id.optional(),                // hanya dipakai untuk area Penunjang
  kebersihan_id: id.optional(),              // cross-check pekerjaan petugas CS
});

export const updateSchema = dasarSchema.extend({
  hapus_foto_ids: z.array(id).max(20).default([]),
});

export function parseJson(raw, schema) {
  let obj;
  try { obj = JSON.parse(raw ?? ''); }
  catch { throw new HttpError(400, 'Field "payload" harus berisi JSON yang valid'); }
  return schema.parse(obj);
}

export const clientIp = (req) => (req.ip || '').replace('::ffff:', '').slice(0, 45);

export function bolehKelola(user, sv) {
  if (user.role === 'ADMIN' || Number(sv.supervisor_id) === Number(user.id)) return;
  throw new HttpError(403, 'Hanya pembuat supervisi atau admin yang boleh mengubahnya');
}

export async function validasiReferensi(run, { petugas_id, shift_id }) {
  const [p] = await run(`SELECT id FROM petugas WHERE id = @id AND is_active = 1`, { id: petugas_id });
  if (!p) throw new HttpError(400, 'Petugas tidak ditemukan atau nonaktif');
  const [s] = await run(`SELECT id FROM shift WHERE id = @id`, { id: shift_id });
  if (!s) throw new HttpError(400, 'Shift tidak ditemukan');
}

// Semua indikator aktif wajib dijawab. N/A hanya jika indikator boleh_na.
// Skor = Σ(skor × bobot) / Σ(bobot) dari indikator yang dinilai.
export async function hitungPenilaian(run, templateId, jawaban) {
  const indikator = await run(
    `SELECT id, nama, skala_id, bobot, boleh_na
     FROM indikator WHERE template_id = @templateId AND is_active = 1
     ORDER BY urutan, id`, { templateId });
  const opsi = await run(
    `SELECT id, skala_id, label, skor, is_temuan FROM skala_opsi
     WHERE skala_id IN (SELECT skala_id FROM indikator WHERE template_id = @templateId AND is_active = 1)`,
    { templateId });

  const map = new Map(jawaban.map((j) => [j.indikator_id, j]));
  if (map.size !== jawaban.length) throw new HttpError(400, 'Ada indikator yang dikirim dua kali');
  if (map.size > indikator.length) throw new HttpError(400, 'Ada indikator yang bukan bagian dari ceklis ini');

  const baris = [];
  let sumBobot = 0, sumNilai = 0, temuan = 0;

  for (const ind of indikator) {
    const j = map.get(ind.id);
    if (!j) throw new HttpError(400, `Indikator "${ind.nama}" belum dinilai`);

    let row = {
      indikator_id: ind.id, nama_indikator: ind.nama, bobot: ind.bobot,
      opsi_id: null, label_opsi: null, skor: null, is_temuan: false,
      catatan: j.catatan || null,
    };

    if (j.opsi_id === null) {
      if (!ind.boleh_na) throw new HttpError(400, `Indikator "${ind.nama}" tidak boleh dikosongkan`);
    } else {
      const o = opsi.find((x) => x.id === j.opsi_id && x.skala_id === ind.skala_id);
      if (!o) throw new HttpError(400, `Pilihan nilai untuk "${ind.nama}" tidak valid`);
      row = { ...row, opsi_id: o.id, label_opsi: o.label, skor: o.skor, is_temuan: !!o.is_temuan };
      sumBobot += ind.bobot;
      sumNilai += o.skor * ind.bobot;
      if (o.is_temuan) temuan++;
    }
    baris.push(row);
  }

  if (sumBobot === 0) throw new HttpError(400, 'Minimal satu indikator harus dinilai');
  return { baris, total_skor: Math.round((sumNilai / sumBobot) * 100) / 100, jumlah_temuan: temuan };
}

export async function kategoriDari(run, skor) {
  const [k] = await run(
    `SELECT TOP 1 nama, warna FROM kategori_skor WHERE @skor >= batas_min ORDER BY batas_min DESC`,
    { skor });
  return k ?? null;
}

const uraianDari = (r) =>
  [`${r.nama_indikator}: ${r.label_opsi}`, r.catatan].filter(Boolean).join(' - ').slice(0, 500);

export async function buatTindakLanjut(run, { detailId, areaId, petugasId, row }) {
  await run(
    `INSERT INTO tindak_lanjut(supervisi_detail_id, area_id, petugas_id, uraian_temuan)
     VALUES (@detailId, @areaId, @petugasId, @uraian)`,
    { detailId, areaId, petugasId, uraian: uraianDari(row) });
}

export async function updateUraianTindakLanjut(run, { tlId, row }) {
  await run(`UPDATE tindak_lanjut SET uraian_temuan = @uraian WHERE id = @tlId`,
    { tlId, uraian: uraianDari(row) });
}

export async function hapusTindakLanjutOpen(run, tlId) {
  await run(`DELETE FROM tindak_lanjut_foto WHERE tindak_lanjut_id = @tlId`, { tlId });
  await run(`DELETE FROM tindak_lanjut WHERE id = @tlId`, { tlId });
}

/** Cross-check: pekerjaan CS harus selesai, di area yang sama, dan belum dicek. */
export async function cekKebersihan(run, kebersihanId, areaId) {
  const [k] = await run(
    `SELECT k.id, k.status,
            COALESCE(k.area_id, (SELECT TOP 1 ab.id FROM area ab
              WHERE ab.kode_area = 'BGS-' + k.kode_bangsal AND ab.is_active = 1)) AS area_cek_id,
            (SELECT sc.id FROM supervisi sc WHERE sc.id = k.supervisi_id AND sc.is_deleted = 0) AS supervisi_cek_id
     FROM kebersihan_cs k WITH (UPDLOCK, ROWLOCK)
     WHERE k.id = @id AND k.is_deleted = 0`, { id: kebersihanId });
  if (!k) throw new HttpError(404, 'Pekerjaan CS tidak ditemukan');
  if (k.status !== 'SELESAI') throw new HttpError(400, 'Pekerjaan CS belum selesai');
  if (k.supervisi_cek_id) throw new HttpError(409, 'Pekerjaan CS ini sudah dicek supervisi');
  if (Number(k.area_cek_id) !== Number(areaId)) throw new HttpError(400, 'Area supervisi tidak sesuai dengan pekerjaan CS');
}

export async function tautkanKebersihan(run, kebersihanId, supervisiId) {
  await run(`UPDATE kebersihan_cs SET supervisi_id = @svId, updated_at = SYSDATETIME() WHERE id = @id`,
    { id: kebersihanId, svId: supervisiId });
}
