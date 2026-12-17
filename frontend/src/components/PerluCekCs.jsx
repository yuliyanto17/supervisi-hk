import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, ClipboardCheck } from 'lucide-react';
import { useKebersihanPerluCek } from '../lib/queries.js';
import { labelJenis, menuDariKode } from '../lib/kebersihan.js';
import { formatJam } from '../lib/format.js';
import { Card, Skeleton, cn } from './ui.jsx';

// Beranda supervisi: pekerjaan CS hari ini yang bisa langsung di-cross-check
export default function PerluCekCs() {
  const q = useKebersihanPerluCek();
  if (q.isLoading) return <Skeleton className="h-28" />;
  if (q.error) return null;   // tidak mengganggu menu utama bila gagal dimuat

  const rows = q.data.data;
  const sudah = q.data.sudah_dicek;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b border-slate-100 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600">
          <ClipboardCheck className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold leading-tight text-slate-800">Hasil kerja CS hari ini</h2>
          <p className="text-xs text-slate-500">
            {rows.length ? `${rows.length} perlu dicek` : 'Semua sudah dicek'}
            {sudah > 0 && <> · <span className="text-emerald-600">{sudah} sudah dicek</span></>}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="flex items-center justify-center gap-2 p-5 text-sm text-slate-500">
          <CheckCircle2 className="size-4 text-emerald-500" />
          {sudah ? 'Tidak ada pekerjaan CS yang menunggu dicek.' : 'Belum ada pekerjaan CS yang selesai hari ini.'}
        </p>
      ) : (
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
          {rows.map((r) => {
            const m = menuDariKode(r.menu);
            const Ikon = m?.ikon ?? ClipboardCheck;
            const jenis = labelJenis(r.jenis_pembersihan);
            return (
              <li key={r.id}>
                <Link to={`/input/cek/${r.id}`}
                      className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50 active:bg-slate-100">
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-white',
                    m?.gradien ?? 'from-slate-500 to-slate-600')}>
                    <Ikon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-800">{r.lokasi}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {m?.singkat}{jenis && ` · ${jenis}`} · {r.petugas} · selesai {formatJam(r.waktu_selesai)}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white">Cek</span>
                  <ChevronRight className="size-4 shrink-0 text-slate-400" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
