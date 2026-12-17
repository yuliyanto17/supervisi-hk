const tgl = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const jam = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });

export const formatTanggal = (d) => tgl.format(new Date(d));
export const formatJam = (d) => jam.format(new Date(d)).replace('.', ':');
export const formatWaktu = (d) => `${formatTanggal(d)}, ${formatJam(d)}`;

// dari string 'YYYY-MM-DD' (tanpa geser zona waktu)
export const formatTgl = (s) => tgl.format(new Date(`${s}T00:00:00`));

export const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const geserHari = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};