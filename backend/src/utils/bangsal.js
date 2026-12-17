import { querySimrs } from '../config/db-simrs.js';

// Bangsal & ruangan dari SIMRS (query dari tim SIMRS + Kode_Bangsal untuk relasi).
const SQL_BANGSAL = `
  SELECT DISTINCT S.Kode_Bangsal, B.Nama_Bangsal, S.Kode_Ruang, RM.Nama_RuangM
  FROM STATUS_KAMAR AS S
  LEFT JOIN M_RUANG_MASTER AS RM ON S.Kode_Ruang = RM.Kode_RuangM
  LEFT JOIN M_BANGSAL AS B ON S.Kode_Bangsal = B.Kode_Bangsal`;

const CACHE_MS = 10 * 60 * 1000;
let cache = null;
let waktuCache = 0;

const bersih = (v) => (v == null ? '' : String(v).trim());

function susun(rows) {
  const map = new Map();
  for (const r of rows) {
    const kode = bersih(r.Kode_Bangsal);
    if (!kode) continue;
    if (!map.has(kode)) map.set(kode, { kode_bangsal: kode, nama_bangsal: bersih(r.Nama_Bangsal) || kode, ruang: [] });
    const kodeRuang = bersih(r.Kode_Ruang);
    const b = map.get(kode);
    if (kodeRuang && !b.ruang.some((x) => x.kode_ruang === kodeRuang)) {
      b.ruang.push({ kode_ruang: kodeRuang, nama_ruang: bersih(r.Nama_RuangM) || kodeRuang });
    }
  }
  const urut = (a, b) => a.localeCompare(b, 'id', { numeric: true });
  const list = [...map.values()].sort((a, b) => urut(a.nama_bangsal, b.nama_bangsal));
  for (const b of list) b.ruang.sort((x, y) => urut(x.nama_ruang, y.nama_ruang));
  return list;
}

/** [{ kode_bangsal, nama_bangsal, ruang: [{ kode_ruang, nama_ruang }] }] */
export async function daftarBangsal() {
  if (cache && Date.now() - waktuCache < CACHE_MS) return cache;
  try {
    cache = susun(await querySimrs(SQL_BANGSAL));
    waktuCache = Date.now();
  } catch (e) {
    if (!cache) throw e; // pakai cache lama bila SIMRS sedang tidak bisa diakses
    console.error('✖ Gagal memuat bangsal SIMRS, memakai cache lama:', e.message);
  }
  return cache;
}

export async function cariBangsal(kodeBangsal, kodeRuang) {
  const b = (await daftarBangsal()).find((x) => x.kode_bangsal === kodeBangsal);
  if (!b) return null;
  if (kodeRuang == null) return { bangsal: b, ruang: null };
  const r = b.ruang.find((x) => x.kode_ruang === kodeRuang);
  return r ? { bangsal: b, ruang: r } : null;
}
