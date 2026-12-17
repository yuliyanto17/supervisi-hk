import { Bath, BedDouble, Building2, Footprints, HardHat, Trash2 } from 'lucide-react';

// Portal petugas CS (terpisah dari menu supervisi)
export const CS_BASE = '/input-kebersihan';

// Konfigurasi menu input petugas CS (harus sama dengan MENU di backend kebersihan.service.js)
//   lokasi: RUANG  = bangsal -> ruangan (SIMRS)
//           AREA   = area dengan tipe_area_id tertentu
//           SAMPAH = Rawat Inap (bangsal) atau Penunjang (area tipe 3)
//           TEKS   = nama project + lokasi diketik; banyak petugas, ada checker & status awal
export const MENU_CS = [
  {
    kode: 'RUANGAN', slug: 'ruangan', judul: 'Pembersihan Ruangan', singkat: 'Ruangan',
    deskripsi: 'Bangsal & kamar rawat inap', ikon: BedDouble,
    gradien: 'from-sky-500 to-blue-600', lokasi: 'RUANG', jenis: true,
  },
  {
    kode: 'KAMAR_MANDI', slug: 'kamar-mandi', judul: 'Kamar Mandi', singkat: 'Kamar Mandi',
    deskripsi: 'Toilet umum', ikon: Bath,
    gradien: 'from-cyan-500 to-teal-600', lokasi: 'AREA', tipe: 2,
  },
  {
    kode: 'SELASAR', slug: 'selasar', judul: 'Selasar Umum', singkat: 'Selasar',
    deskripsi: 'Lorong & area publik', ikon: Footprints,
    gradien: 'from-emerald-500 to-green-600', lokasi: 'AREA', tipe: 1,
  },
  {
    kode: 'PENUNJANG', slug: 'penunjang', judul: 'Area Penunjang', singkat: 'Penunjang',
    deskripsi: 'Ruang penunjang medis', ikon: Building2,
    gradien: 'from-violet-500 to-purple-600', lokasi: 'AREA', tipe: 3, jenis: true,
  },
  {
    kode: 'SAMPAH', slug: 'sampah', judul: 'Pembuangan Sampah', singkat: 'Sampah',
    deskripsi: 'Rawat inap & penunjang', ikon: Trash2,
    gradien: 'from-amber-500 to-orange-600', lokasi: 'SAMPAH',
  },
  {
    kode: 'PROJECT', slug: 'project', judul: 'Project Pembersihan', singkat: 'Project',
    deskripsi: 'Pekerjaan khusus / terjadwal', ikon: HardHat,
    gradien: 'from-rose-500 to-pink-600', lokasi: 'TEKS',
  },
];

export const menuDariSlug = (slug) => MENU_CS.find((m) => m.slug === slug);
export const menuDariKode = (kode) => MENU_CS.find((m) => m.kode === kode);

export const JENIS_PEMBERSIHAN = [
  { value: 'RUANGAN', label: 'Ruangan' },
  { value: 'RUANGAN_KM', label: 'Ruangan & kamar mandi' },
  { value: 'KAMAR_MANDI', label: 'Kamar mandi' },
  { value: 'SELASAR', label: 'Selasar' },
];
export const labelJenis = (v) => JENIS_PEMBERSIHAN.find((j) => j.value === v)?.label ?? null;

export const STATUS_CS = {
  PROSES: { label: 'Dikerjakan', warna: 'kuning' },
  SELESAI: { label: 'Selesai', warna: 'hijau' },
};
// Project memakai istilah On Progress / Done
export const STATUS_PROJECT = {
  PROSES: { label: 'On Progress', warna: 'kuning' },
  SELESAI: { label: 'Done', warna: 'hijau' },
};
export const statusCs = (menu, status) => (menu === 'PROJECT' ? STATUS_PROJECT : STATUS_CS)[status];

// Petugas yang terakhir dipakai di HP ini -> otomatis terpilih di form berikutnya
const KUNCI_PETUGAS = 'cs_petugas_id';
export const petugasTersimpan = () => localStorage.getItem(KUNCI_PETUGAS) || '';
export const simpanPetugas = (id) => localStorage.setItem(KUNCI_PETUGAS, String(id));

export const durasi = (menit) => {
  if (menit == null) return null;
  if (menit < 60) return `${menit} menit`;
  return `${Math.floor(menit / 60)} jam ${menit % 60} menit`;
};
