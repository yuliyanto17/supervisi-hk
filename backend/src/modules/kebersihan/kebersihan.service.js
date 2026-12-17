import { z } from 'zod';
import { HttpError } from '../../utils/http.js';
import { cariBangsal } from '../../utils/bangsal.js';

// Konfigurasi menu input petugas CS. Kunci = nilai kolom kebersihan_cs.menu
export const MENU = {
  RUANGAN:     { lokasi: 'RUANG', jenis: true },   // bangsal -> ruangan (SIMRS)
  KAMAR_MANDI: { lokasi: 'AREA', tipe: 2 },
  SELASAR:     { lokasi: 'AREA', tipe: 1 },
  PENUNJANG:   { lokasi: 'AREA', tipe: 3, jenis: true },
  SAMPAH:      { lokasi: 'SAMPAH' },              // Rawat Inap -> bangsal, Penunjang -> area tipe 3
  PROJECT:     { lokasi: 'TEKS' },                // nama project + lokasi diketik, banyak petugas, ada checker
};
export const JENIS = ['RUANGAN', 'RUANGAN_KM', 'KAMAR_MANDI', 'SELASAR'];

const teks = (max) => z.string().trim().min(1).max(max);

export const mulaiSchema = z.object({
  menu: z.enum(Object.keys(MENU)),
  sumber: z.enum(['RAWAT_INAP', 'PENUNJANG']).nullish(),   // khusus SAMPAH
  kode_bangsal: teks(30).nullish(),
  kode_ruang: teks(30).nullish(),
  area_id: z.coerce.number().int().positive().nullish(),
  jenis_pembersihan: z.enum(JENIS).nullish(),
  petugas_id: z.coerce.number().int().positive().nullish(),
  catatan: z.string().trim().max(500).nullish(),
  // khusus PROJECT
  petugas_ids: z.array(z.coerce.number().int().positive()).max(30).nullish(),
  checker_id: z.coerce.number().int().positive().nullish(),
  nama_project: teks(150).nullish(),
  lokasi_teks: teks(150).nullish(),
  status: z.enum(['PROSES', 'SELESAI']).nullish(),   // status awal (PROJECT boleh langsung SELESAI)
});

export const selesaiSchema = z.object({
  catatan: z.string().trim().max(500).nullish(),
});

async function areaDenganTipe(run, areaId, tipe) {
  if (!areaId) throw new HttpError(400, 'Pilih area terlebih dahulu');
  const [a] = await run(
    `SELECT id FROM area WHERE id = @id AND tipe_area_id = @tipe AND is_active = 1`, { id: areaId, tipe });
  if (!a) throw new HttpError(400, 'Area tidak valid untuk menu ini');
  return { area_id: a.id };
}

async function bangsalValid(kodeBangsal, kodeRuang) {
  if (!kodeBangsal) throw new HttpError(400, 'Pilih bangsal terlebih dahulu');
  if (kodeRuang === undefined) {
    const hasil = await cariBangsal(kodeBangsal, null);
    if (!hasil) throw new HttpError(400, 'Bangsal tidak ditemukan di SIMRS');
    return { kode_bangsal: kodeBangsal, nama_bangsal: hasil.bangsal.nama_bangsal };
  }
  if (!kodeRuang) throw new HttpError(400, 'Pilih ruangan terlebih dahulu');
  const hasil = await cariBangsal(kodeBangsal, kodeRuang);
  if (!hasil) throw new HttpError(400, 'Ruangan tidak ditemukan pada bangsal tersebut');
  return {
    kode_bangsal: kodeBangsal, nama_bangsal: hasil.bangsal.nama_bangsal,
    kode_ruang: kodeRuang, nama_ruang: hasil.ruang.nama_ruang,
  };
}

/**
 * Petugas, checker & data project. Menu biasa: 1 petugas. PROJECT: banyak petugas + checker wajib.
 * Hasil: { petugas: [id...] (urutan pertama = petugas utama), checker_id, nama_project, lokasi_teks, status }
 */
export async function tentukanPelaksana(run, body) {
  const project = body.menu === 'PROJECT';
  const ids = project ? [...new Set(body.petugas_ids ?? [])] : body.petugas_id ? [body.petugas_id] : [];
  if (!ids.length) throw new HttpError(400, project ? 'Pilih minimal 1 petugas' : 'Pilih nama petugas');

  const aktif = await run(
    `SELECT id FROM petugas WHERE is_active = 1 AND id IN (SELECT CAST(value AS INT) FROM OPENJSON(@ids))`,
    { ids: JSON.stringify(ids) });
  if (aktif.length !== ids.length) throw new HttpError(400, 'Petugas tidak ditemukan atau nonaktif');

  if (!project) return { petugas: ids, checker_id: null, nama_project: null, lokasi_teks: null, status: 'PROSES' };

  if (!body.checker_id) throw new HttpError(400, 'Pilih checker');
  const [c] = await run(`SELECT id FROM users WHERE id = @id AND role = 'SUPERVISOR'`, { id: body.checker_id });
  if (!c) throw new HttpError(400, 'Checker tidak ditemukan');
  if (!body.nama_project) throw new HttpError(400, 'Isi nama project');
  if (!body.lokasi_teks) throw new HttpError(400, 'Isi lokasi project');
  return {
    petugas: ids, checker_id: c.id, nama_project: body.nama_project, lokasi_teks: body.lokasi_teks,
    status: body.status === 'SELESAI' ? 'SELESAI' : 'PROSES',
  };
}

/** Validasi lokasi & jenis sesuai menu. Nama bangsal/ruang diambil dari server, bukan dari klien. */
export async function tentukanLokasi(run, body) {
  const cfg = MENU[body.menu];
  let lokasi;
  if (cfg.lokasi === 'TEKS') {
    lokasi = {};   // lokasi diketik (lihat tentukanPelaksana)
  } else if (cfg.lokasi === 'RUANG') {
    lokasi = await bangsalValid(body.kode_bangsal, body.kode_ruang ?? '');
  } else if (cfg.lokasi === 'AREA') {
    lokasi = await areaDenganTipe(run, body.area_id, cfg.tipe);
  } else if (body.sumber === 'RAWAT_INAP') {
    lokasi = await bangsalValid(body.kode_bangsal, undefined);
  } else if (body.sumber === 'PENUNJANG') {
    lokasi = await areaDenganTipe(run, body.area_id, 3);
  } else {
    throw new HttpError(400, 'Pilih ruangan: Rawat Inap atau Penunjang');
  }

  if (cfg.jenis && !body.jenis_pembersihan) throw new HttpError(400, 'Pilih jenis pembersihan');
  return {
    kode_bangsal: null, nama_bangsal: null, kode_ruang: null, nama_ruang: null, area_id: null,
    ...lokasi,
    jenis_pembersihan: cfg.jenis ? body.jenis_pembersihan : null,
  };
}

// Label lokasi siap tampil (dipakai di semua SELECT)
export const LOKASI_SQL = `COALESCE(a.nama_area, k.lokasi_teks,
  CASE WHEN k.nama_ruang IS NOT NULL THEN k.nama_ruang + ' · ' + k.nama_bangsal ELSE k.nama_bangsal END)`;

export const FROM_SQL = `
  FROM kebersihan_cs k
  JOIN petugas p     ON p.id = k.petugas_id
  LEFT JOIN area a   ON a.id = k.area_id
  LEFT JOIN users u  ON u.id = k.checker_id`;

// Area supervisi untuk cross-check: area langsung, atau area bangsal hasil import SIMRS (BGS-<kode>)
export const AREA_CEK_SQL = `COALESCE(k.area_id, (SELECT TOP 1 ab.id FROM area ab
    WHERE ab.kode_area = 'BGS-' + k.kode_bangsal AND ab.is_active = 1))`;

// Supervisi cross-check yang masih berlaku (supervisi terhapus dianggap belum dicek)
export const SUPERVISI_CEK_SQL = `(SELECT CAST(sc.id AS INT) FROM supervisi sc
    WHERE sc.id = k.supervisi_id AND sc.is_deleted = 0)`;

// Semua nama petugas (project bisa beberapa orang); menu biasa cukup petugas utama
export const PETUGAS_SQL = `COALESCE((
    SELECT STRING_AGG(pp.nama, ', ') WITHIN GROUP (ORDER BY kp.urutan)
    FROM kebersihan_cs_petugas kp JOIN petugas pp ON pp.id = kp.petugas_id
    WHERE kp.kebersihan_id = k.id), p.nama)`;

// Filter petugas: petugas utama atau anggota tim project
export const FILTER_PETUGAS_SQL = `(k.petugas_id = @petugasId OR EXISTS (
    SELECT 1 FROM kebersihan_cs_petugas kp WHERE kp.kebersihan_id = k.id AND kp.petugas_id = @petugasId))`;
