import { Bath, BedDouble, Building2, Footprints, MapPin } from 'lucide-react';

// Tampilan kartu "jenis supervisi" di halaman Input Supervisi.
// Kunci = tipe_area.kode di database; slug URL = kode huruf kecil (/input/bangsal).
// Tipe area baru yang belum terdaftar di sini tetap muncul dengan tampilan bawaan.
const TAMPILAN = {
  BANGSAL:   { judul: 'Supervisi Bangsal', deskripsi: 'Ruang rawat inap', ikon: BedDouble, gradien: 'from-sky-500 to-blue-600' },
  TOILET:    { judul: 'Supervisi Toilet Umum', deskripsi: 'Kamar mandi / toilet umum', ikon: Bath, gradien: 'from-cyan-500 to-teal-600' },
  SELASAR:   { judul: 'Supervisi Selasar Umum', deskripsi: 'Lorong & area publik', ikon: Footprints, gradien: 'from-emerald-500 to-green-600' },
  PENUNJANG: { judul: 'Supervisi Penunjang', deskripsi: 'Ruang penunjang medis', ikon: Building2, gradien: 'from-violet-500 to-purple-600' },
};
const URUTAN = ['BANGSAL', 'TOILET', 'SELASAR', 'PENUNJANG'];

export const slugJenis = (kode) => String(kode).toLowerCase();

/** tipe_area dari /ref/tipe-area -> daftar kartu terurut */
export function daftarJenis(tipeArea = []) {
  return tipeArea
    .map((t) => ({
      ...t,
      slug: slugJenis(t.kode),
      judul: `Supervisi ${t.nama}`, deskripsi: '', ikon: MapPin, gradien: 'from-slate-500 to-slate-600',
      ...TAMPILAN[t.kode],
    }))
    .sort((a, b) => {
      const x = URUTAN.indexOf(a.kode); const y = URUTAN.indexOf(b.kode);
      return (x < 0 ? 99 : x) - (y < 0 ? 99 : y);
    });
}
