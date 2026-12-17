// Migrasi "Supervisi Bangsal". Aman dijalankan berulang (idempoten).
//   npm run migrate:bangsal
// 1. Membuat template ceklis BANGSAL + tipe area BANGSAL
// 2. Mengisi indikator ceklis bangsal dari INDIKATOR_BANGSAL di bawah (hanya jika template masih kosong)
// 3. Mengimpor daftar bangsal dari SIMRS menjadi area tipe Bangsal (jika SIMRS_DB_* sudah diatur)
import { query, getPool } from '../config/db.js';
import { simrsAktif } from '../config/db-simrs.js';
import { daftarBangsal } from '../utils/bangsal.js';

// Isi daftar indikator penilaian bangsal di sini, lalu jalankan ulang script.
//   skala: 'KEBERSIHAN' (Bersih/Kotor/...) atau 'AROMA'
//   boleh_na: true jika indikator boleh "Tidak ada" (misal fasilitas yang tidak selalu ada)
const INDIKATOR_BANGSAL = [
  // ---- Ruangan ----
  { nama: 'Ruangan – Sawang' },
  { nama: 'Ruangan – Dinding' },
  { nama: 'Ruangan – Kebersihan Lantai' },
  { nama: 'Ruangan – Kondisi Debu' },
  { nama: 'Ruangan – Kondisi Kaca', boleh_na: true },
  { nama: 'Ruangan – Tempat Sampah Dalam', boleh_na: true },
  // ---- Toilet (kamar mandi pasien) ----
  { nama: 'Toilet – Plafon' },
  { nama: 'Toilet – Dinding' },
  { nama: 'Toilet – Bopen / Exhaust', boleh_na: true },
  { nama: 'Toilet – Pintu' },
  { nama: 'Toilet – Kran' },
  { nama: 'Toilet – Lantai' },
  { nama: 'Toilet – Kloset & Wastafel' },
  { nama: 'Toilet – Aroma', skala: 'AROMA' },
];

const ok = (m) => console.log(`  ✔ ${m}`);
const info = (m) => console.log(`  • ${m}`);

try {
  await query(`
    IF NOT EXISTS (SELECT 1 FROM template_ceklis WHERE kode = 'BANGSAL')
      INSERT INTO template_ceklis (kode, nama) VALUES ('BANGSAL', 'Bangsal')`);
  const [tpl] = await query(`SELECT id FROM template_ceklis WHERE kode = 'BANGSAL'`);
  ok(`template ceklis BANGSAL (id ${tpl.id})`);

  await query(`
    IF NOT EXISTS (SELECT 1 FROM tipe_area WHERE kode = 'BANGSAL')
      INSERT INTO tipe_area (kode, nama, template_id) VALUES ('BANGSAL', 'Bangsal', @tpl)`, { tpl: tpl.id });
  const [tipe] = await query(`SELECT id FROM tipe_area WHERE kode = 'BANGSAL'`);
  ok(`tipe area BANGSAL (id ${tipe.id})`);

  /* ---------- indikator ---------- */
  const [{ n }] = await query(`SELECT COUNT(*) AS n FROM indikator WHERE template_id = @tpl`, { tpl: tpl.id });
  if (n > 0) {
    ok(`indikator bangsal sudah ada (${n}), tidak diubah`);
  } else if (!INDIKATOR_BANGSAL.length) {
    info('indikator bangsal BELUM diisi: lengkapi INDIKATOR_BANGSAL di script ini lalu jalankan ulang');
  } else {
    const skala = await query(`SELECT id, kode FROM skala`);
    for (const [i, ind] of INDIKATOR_BANGSAL.entries()) {
      const s = skala.find((x) => x.kode === (ind.skala ?? 'KEBERSIHAN'));
      if (!s) throw new Error(`Skala '${ind.skala}' tidak dikenal (indikator ${ind.nama})`);
      await query(
        `INSERT INTO indikator (template_id, nama, skala_id, bobot, boleh_na, urutan)
         VALUES (@tpl, @nama, @skala, @bobot, @na, @urutan)`,
        { tpl: tpl.id, nama: ind.nama, skala: s.id, bobot: ind.bobot ?? 1, na: !!ind.boleh_na, urutan: i + 1 });
    }
    ok(`${INDIKATOR_BANGSAL.length} indikator bangsal ditambahkan`);
  }

  /* ---------- area bangsal dari SIMRS ---------- */
  if (!simrsAktif()) {
    info('SIMRS belum diatur: area bangsal tidak diimpor (isi SIMRS_DB_* lalu jalankan ulang, atau tambah area manual)');
  } else {
    const bangsal = await daftarBangsal();
    let baru = 0;
    for (const b of bangsal) {
      const kode = `BGS-${b.kode_bangsal}`.slice(0, 30);
      const [r] = await query(
        `IF NOT EXISTS (SELECT 1 FROM area WHERE kode_area = @kode)
         BEGIN
           INSERT INTO area (kode_area, nama_area, tipe_area_id) VALUES (@kode, @nama, @tipe);
           SELECT 1 AS baru;
         END`,
        { kode, nama: b.nama_bangsal.slice(0, 150), tipe: tipe.id });
      if (r?.baru) baru++;
    }
    ok(`area bangsal dari SIMRS: ${baru} baru, ${bangsal.length - baru} sudah ada`);
  }
  console.log('Migrasi supervisi bangsal selesai.');
} catch (e) {
  console.error('✖ Migrasi gagal:', e.message);
  process.exitCode = 1;
} finally {
  await (await getPool()).close();
  process.exit();
}
