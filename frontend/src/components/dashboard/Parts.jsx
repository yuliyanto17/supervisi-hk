import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, ChevronLeft, ChevronRight, ClipboardCheck, Flag, Wrench } from 'lucide-react';
import { api } from '../../lib/api.js';
import { kategoriDari } from '../../lib/skor.js';
import { formatTgl } from '../../lib/format.js';
import { Button, Card, Skeleton, cn, tone } from '../ui.jsx';

// dua kelas pertama dari tone().soft = latar + warna teks
const softBox = (w) => tone(w).soft.split(' ').slice(0, 2).join(' ');

/* ---------- Progres hari ini ---------- */
export function ProgresHariIni() {
  const { data, isLoading } = useQuery({
    queryKey: ['progres'],
    queryFn: () => api.get('/dashboard/progres'),
    refetchInterval: 60_000,
  });
  const [buka, setBuka] = useState(null);

  if (isLoading) return <Skeleton className="h-40" />;
  if (!data) return null;

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-bold text-slate-800">Progres hari ini</h2>
        <span className="text-sm text-slate-500">{formatTgl(data.tanggal)}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {data.shift.map((s) => {
          const persen = s.total ? (s.sudah / s.total) * 100 : 0;
          const lengkap = s.total > 0 && s.sudah >= s.total;
          return (
            <div key={s.id} className="rounded-xl bg-slate-50 p-3.5">
              <div className="flex items-baseline justify-between">
                <p className="font-semibold text-slate-800">
                  Shift {s.nama} <span className="text-xs font-normal text-slate-400">{s.jam_mulai}–{s.jam_selesai}</span>
                </p>
                <p className="tabular-nums text-slate-500"><b className="text-lg text-slate-800">{s.sudah}</b>/{s.total} area</p>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200">
                <motion.div
                  className={cn('h-full rounded-full', lengkap ? 'bg-emerald-500' : 'bg-brand-500')}
                  initial={{ width: 0 }} animate={{ width: `${persen}%` }}
                  transition={{ duration: 0.7, ease: 'easeOut' }}
                />
              </div>
              {s.belum.length > 0 ? (
                <button type="button" onClick={() => setBuka(buka === s.id ? null : s.id)}
                        className="mt-2 text-xs font-semibold text-brand-700 hover:underline">
                  {buka === s.id ? 'Sembunyikan' : `Lihat ${s.belum.length} area yang belum`}
                </button>
              ) : (
                <p className="mt-2 text-xs font-medium text-emerald-600">Semua area sudah disupervisi</p>
              )}
              <AnimatePresence initial={false}>
                {buka === s.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {s.belum.map((a) => (
                        <span key={a.id} className="rounded-lg bg-white px-2 py-1 text-xs text-slate-600 ring-1 ring-slate-200">
                          {a.nama_area}
                        </span>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ---------- Kartu ringkasan ---------- */
function Stat({ icon: Icon, box, label, value, sub, loading }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', box)}><Icon className="size-5" /></span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-slate-500">{label}</p>
          {loading ? <Skeleton className="mt-1 h-7 w-14" /> : (
            <p className="text-2xl font-extrabold tabular-nums text-slate-800">{value}</p>
          )}
        </div>
      </div>
      {sub && !loading && <p className="mt-2 truncate text-xs text-slate-500">{sub}</p>}
    </Card>
  );
}

export function StatCards({ ringkasan, tl, kategori, loading }) {
  const skor = ringkasan?.jumlah ? Number(ringkasan.rata_skor) : null;
  const kat = kategoriDari(skor, kategori);
  const belum = tl ? tl.open + tl.proses : 0;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat icon={ClipboardCheck} box="bg-brand-50 text-brand-600" label="Jumlah supervisi"
            value={ringkasan?.jumlah ?? 0} loading={loading} />
      <Stat icon={Activity} box={softBox(kat?.warna)} label="Rata-rata skor"
            value={skor == null ? '–' : Math.round(skor)} sub={kat?.nama} loading={loading} />
      <Stat icon={Flag} box="bg-amber-50 text-amber-600" label="Total temuan"
            value={ringkasan?.total_temuan ?? 0} loading={loading} />
      <Stat icon={Wrench} box={belum > 0 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'}
            label="Temuan belum selesai" value={belum} sub={tl ? `${tl.selesai} sudah selesai` : null} loading={!tl} />
    </div>
  );
}

/* ---------- Tren skor ---------- */
const BAR = { hijau: 'bg-emerald-400', kuning: 'bg-amber-400', merah: 'bg-red-400' };

export function TrenChart({ data, kategori, loading }) {
  const [aktif, setAktif] = useState(null);
  const sel = aktif != null ? data?.[aktif] : null;

  return (
    <Card className="p-4 sm:p-5 lg:col-span-2">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-slate-800">Tren rata-rata skor</h2>
          <p className="text-xs text-slate-500">Per hari, sesuai filter</p>
        </div>
        <p className="min-h-10 text-right text-sm text-slate-600">
          {sel ? (
            <>
              <b className="text-slate-800">{formatTgl(sel.tanggal)}</b><br />
              skor {Math.round(sel.rata_skor)} · {sel.jumlah} supervisi
            </>
          ) : <span className="text-slate-400">Sentuh batang untuk detail</span>}
        </p>
      </div>

      {loading ? <Skeleton className="h-40" /> : !data?.length ? (
        <div className="grid h-40 place-items-center text-sm text-slate-400">Belum ada data</div>
      ) : (
        <>
          <div className="flex h-40 items-end gap-1" onMouseLeave={() => setAktif(null)}>
            {data.map((d, i) => {
              const w = kategoriDari(Number(d.rata_skor), kategori)?.warna;
              return (
                <button key={d.tanggal} type="button" aria-label={`${d.tanggal}: skor ${Math.round(d.rata_skor)}`}
                        onMouseEnter={() => setAktif(i)} onClick={() => setAktif(i)}
                        className="flex h-full min-w-0 flex-1 items-end">
                  <motion.div
                    className={cn('w-full rounded-t-md transition-opacity', BAR[w] ?? 'bg-slate-300',
                      aktif != null && aktif !== i && 'opacity-40')}
                    initial={{ height: 0 }} animate={{ height: `${Math.max(Number(d.rata_skor), 4)}%` }}
                    transition={{ duration: 0.5, delay: Math.min(i * 0.015, 0.4) }}
                  />
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-400">
            <span>{formatTgl(data[0].tanggal)}</span>
            <span>{formatTgl(data[data.length - 1].tanggal)}</span>
          </div>
        </>
      )}
    </Card>
  );
}

/* ---------- Indikator paling sering bermasalah ---------- */
export function IndikatorTemuan({ data, loading }) {
  const maks = Math.max(1, ...(data ?? []).map((d) => d.jumlah));
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="font-bold text-slate-800">Paling sering bermasalah</h2>
      <p className="mb-3 text-xs text-slate-500">Jumlah temuan per indikator</p>
      {loading ? <Skeleton className="h-40" /> : !data?.length ? (
        <div className="grid h-40 place-items-center text-sm text-slate-400">Belum ada temuan</div>
      ) : (
        <ul className="space-y-3">
          {data.map((d) => (
            <li key={d.nama}>
              <div className="mb-1 flex justify-between text-sm">
                <span className="truncate font-medium text-slate-700">{d.nama}</span>
                <span className="tabular-nums text-slate-500">{d.jumlah}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <motion.div className="h-full rounded-full bg-amber-400" initial={{ width: 0 }}
                            animate={{ width: `${(d.jumlah / maks) * 100}%` }} transition={{ duration: 0.6 }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- Paginasi ---------- */
export function Pagination({ page, totalHalaman, total, onPage }) {
  if (!total) return null;
  return (
    <div className="mt-4 flex items-center justify-between gap-3">
      <p className="text-sm text-slate-500">{total} data · hal. {page}/{Math.max(totalHalaman, 1)}</p>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Sebelumnya
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= totalHalaman} onClick={() => onPage(page + 1)}>
          Berikutnya <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}