import { query, sql } from '../config/db.js';
import { HttpError } from './http.js';
import { ambilPegawaiCs } from './kpi.js';

// Tabel `petugas` = salinan lokal pegawai Cleaning Service dari API KPI.
// Relasi lama (supervisi, tindak_lanjut) tetap memakai petugas.id.
const INTERVAL = 10 * 60 * 1000;
let terakhir = 0;
let berjalan = null;

async function simpan(list) {
  const json = JSON.stringify(list.map((p) => ({
    kpi_id: p.id,
    nip: p.nip ? String(p.nip).slice(0, 30) : null,
    nama: String(p.nama_pegawai ?? '').trim().slice(0, 100) || `Pegawai ${p.id}`,
    status: p.status_kepegawaian ? String(p.status_kepegawaian).slice(0, 100) : null,
  })));

  await query(`
    DECLARE @t TABLE (kpi_id INT PRIMARY KEY, nip NVARCHAR(30), nama NVARCHAR(100), status NVARCHAR(100));
    INSERT INTO @t
    SELECT kpi_id, nip, nama, status FROM OPENJSON(@json)
    WITH (kpi_id INT '$.kpi_id', nip NVARCHAR(30) '$.nip', nama NVARCHAR(100) '$.nama', status NVARCHAR(100) '$.status');

    UPDATE p SET p.nama = t.nama, p.kode_petugas = t.nip, p.vendor = t.status, p.is_active = 1
    FROM petugas p JOIN @t t ON t.kpi_id = p.kpi_id;

    INSERT INTO petugas (kpi_id, kode_petugas, nama, vendor, is_active)
    SELECT t.kpi_id, t.nip, t.nama, t.status, 1 FROM @t t
    WHERE NOT EXISTS (SELECT 1 FROM petugas p WHERE p.kpi_id = t.kpi_id);

    -- sudah tidak di unit Cleaning Service -> nonaktif (riwayat tetap tersimpan)
    UPDATE petugas SET is_active = 0
    WHERE kpi_id IS NOT NULL AND is_active = 1 AND kpi_id NOT IN (SELECT kpi_id FROM @t);`,
  { json: { type: sql.NVarChar(sql.MAX), value: json } });
}

/** Sinkronkan paling sering tiap 10 menit. Bila KPI gagal, data lokal terakhir tetap dipakai. */
export function sinkronPetugas({ paksa = false } = {}) {
  if (berjalan) return berjalan;
  if (!paksa && Date.now() - terakhir < INTERVAL) return Promise.resolve();

  berjalan = (async () => {
    try {
      const list = await ambilPegawaiCs();
      // jangan menonaktifkan semua petugas bila API mengembalikan daftar kosong
      if (!list.length) throw new Error('API KPI tidak mengembalikan pegawai Cleaning Service');
      await simpan(list);
      terakhir = Date.now();
    } catch (e) {
      console.error('✖ Sinkron petugas dari KPI gagal:', e.message);
      terakhir = Date.now() - INTERVAL + 60_000; // coba lagi 1 menit kemudian
      const [{ n }] = await query(`SELECT COUNT(*) AS n FROM petugas WHERE is_active = 1`);
      if (!n) throw new HttpError(502, `Gagal mengambil data petugas dari KPI: ${e.message}`);
    } finally {
      berjalan = null;
    }
  })();
  return berjalan;
}
