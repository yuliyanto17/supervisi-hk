import { Link } from 'react-router-dom';
import { ChevronRight, Clock, Wrench } from 'lucide-react';
import { CS_BASE, MENU_CS, menuDariKode, petugasTersimpan } from '../lib/kebersihan.js';
import { useKebersihanProses, useTindakLanjutCs } from '../lib/queries.js';
import { formatJam, formatTanggal } from '../lib/format.js';
import { Badge, Card, ErrorState, FadeUp, Skeleton, cn } from '../components/ui.jsx';

export function KartuMenuCs({ menu, index = 0 }) {
  const Ikon = menu.ikon;
  return (
    <FadeUp delay={index * 0.05}>
      <Link to={`${CS_BASE}/${menu.slug}`}
            className="flex h-full items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 transition hover:shadow-md active:scale-[.98]">
        <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md', menu.gradien)}>
          <Ikon className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-tight text-slate-800">{menu.judul}</span>
          <span className="block truncate text-xs text-slate-500">{menu.deskripsi}</span>
        </span>
      </Link>
    </FadeUp>
  );
}

export function DaftarBelumSelesai({ batas }) {
  const q = useKebersihanProses();
  const saya = petugasTersimpan();
  if (q.isLoading) return <Skeleton className="h-20" />;
  if (q.error) return <ErrorState message={q.error.message} onRetry={q.refetch} />;

  // pekerjaan petugas di HP ini ditaruh paling atas
  const rows = [...q.data].sort((a, b) => (String(b.petugas_id) === saya) - (String(a.petugas_id) === saya));
  const tampil = batas ? rows.slice(0, batas) : rows;
  if (!rows.length) return null;

  return (
    <section>
      <h2 className="mb-2 flex items-center gap-2 px-1 font-bold text-slate-800">
        Belum selesai <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs text-white">{rows.length}</span>
      </h2>
      <p className="mb-3 px-1 text-sm text-slate-500">Ketuk untuk mengunggah foto sesudah dibersihkan.</p>
      <div className="space-y-2">
        {tampil.map((r) => {
          const m = menuDariKode(r.menu);
          return (
            <Link key={r.id} to={`${CS_BASE}/kerja/${r.id}`}
                  className={cn('flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 transition active:scale-[.98]',
                    String(r.petugas_id) === saya ? 'ring-amber-300' : 'ring-slate-200/70')}>
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600">
                <Clock className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-slate-800">{r.judul}</span>
                <span className="block truncate text-xs text-slate-500">
                  {m?.singkat}{r.nama_project && ` · ${r.lokasi}`} · {r.petugas} · {formatTanggal(r.waktu_mulai)} {formatJam(r.waktu_mulai)}
                </span>
              </span>
              <Badge warna="kuning">{r.menu === 'PROJECT' ? 'On Progress' : 'Foto sesudah'}</Badge>
              <ChevronRight className="size-5 shrink-0 text-slate-400" />
            </Link>
          );
        })}
        {batas && rows.length > batas && (
          <Link to={CS_BASE} className="block py-1 text-center text-sm font-semibold text-brand-700">
            Lihat semua ({rows.length})
          </Link>
        )}
      </div>
    </section>
  );
}

/* ---------- pintu ke halaman tindak lanjut temuan ---------- */
function KartuTindakLanjut() {
  const q = useTindakLanjutCs('BELUM');
  const rows = q.data ?? [];
  const open = rows.filter((r) => r.status === 'OPEN').length;
  const area = new Set(rows.map((r) => r.area_id)).size;
  return (
    <Link to={`${CS_BASE}/tindak-lanjut`}
          className={cn('flex items-center gap-3 rounded-2xl p-4 shadow-sm ring-1 transition hover:shadow-md active:scale-[.98]',
            open ? 'bg-red-50 ring-red-200' : 'bg-white ring-slate-200/70')}>
      <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl text-white shadow-md',
        open ? 'bg-gradient-to-br from-red-500 to-rose-600' : 'bg-gradient-to-br from-slate-500 to-slate-600')}>
        <Wrench className="size-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-tight text-slate-800">Tindak Lanjut Temuan</span>
        <span className="block truncate text-xs text-slate-500">
          {q.isLoading ? 'Memuat…'
            : rows.length ? `${open} perlu diperbaiki · ${rows.length - open} menunggu dicek · ${area} area`
            : 'Tidak ada temuan yang perlu diperbaiki'}
        </span>
      </span>
      {open > 0 && <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-sm font-bold text-white">{open}</span>}
      <ChevronRight className="size-5 shrink-0 text-slate-400" />
    </Link>
  );
}

export default function CsMenuPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Input Kebersihan</h1>
        <p className="text-sm text-slate-500">Untuk petugas cleaning service: foto sebelum &amp; sesudah dibersihkan.</p>
      </div>

      <KartuTindakLanjut />

      <div className="grid gap-3 sm:grid-cols-2">
        {MENU_CS.map((m, i) => <KartuMenuCs key={m.kode} menu={m} index={i} />)}
      </div>

      <DaftarBelumSelesai />

      <Card className="p-4 text-sm text-slate-600">
        <b className="text-slate-800">Cara kerja:</b> pilih menu → isi lokasi &amp; nama → ambil foto <b>sebelum</b> → simpan.
        Setelah selesai membersihkan, buka pekerjaan di daftar <b>Belum selesai</b> lalu ambil foto <b>sesudah</b>.
      </Card>
    </div>
  );
}
