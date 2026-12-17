import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { Download, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import { useAreaList, useKategori, useKebersihanProses } from '../lib/queries.js';
import { MENU_CS, STATUS_CS, STATUS_PROJECT, durasi, labelJenis, menuDariKode, statusCs } from '../lib/kebersihan.js';
import { STATUS_TL } from '../lib/status.js';
import { formatJam, formatTgl, geserHari, ymd } from '../lib/format.js';
import { Badge, Card, ErrorState, FadeUp, Skeleton, btn, cn, tone } from '../components/ui.jsx';
import CheckerGate from '../components/CheckerGate.jsx';
import TombolBeranda from '../components/TombolBeranda.jsx';
import Drawer from '../components/Drawer.jsx';
import FilterPanel from '../components/dashboard/FilterPanel.jsx';
import SupervisiDetail from '../components/dashboard/SupervisiDetail.jsx';
import TindakLanjutDetail from '../components/dashboard/TindakLanjutDetail.jsx';
import KebersihanDetail from '../components/dashboard/KebersihanDetail.jsx';
import { IndikatorTemuan, Pagination, ProgresHariIni, StatCards, TrenChart } from '../components/dashboard/Parts.jsx';

const LIMIT = 15;
const FILTER_KEYS = ['area_id', 'petugas_id', 'shift_id', 'tipe_area_id', 'checker_id', 'kategori_id', 'ada_temuan', 'status_tl', 'q'];
const CS_KEYS = ['menu', 'status_cs'];   // filter khusus tab Kebersihan CS
const TAB = ['sv', 'tl', 'cs'];
const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]));

/* ---------- filter tersimpan di URL ---------- */
function useFilters() {
  const [sp, setSp] = useSearchParams();
  const f = {
    dari: sp.get('dari') || ymd(geserHari(new Date(), -29)),
    sampai: sp.get('sampai') || ymd(new Date()),
  };
  for (const k of [...FILTER_KEYS, ...CS_KEYS]) f[k] = sp.get(k) ?? '';
  const tab = TAB.includes(sp.get('tab')) ? sp.get('tab') : 'sv';
  const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);

  const set = useCallback((patch) => {
    setSp((prev) => {
      const n = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v === '' || v == null) n.delete(k); else n.set(k, v);
      }
      if (!('page' in patch)) n.delete('page');
      return n;
    }, { replace: true });
  }, [setSp]);

  const reset = () => setSp(tab === 'sv' ? {} : { tab }, { replace: true });
  return { f, tab, page, set, reset };
}

/* ---------- potongan tampilan ---------- */
function Kosong() {
  return <Card className="p-10 text-center text-sm text-slate-500">Tidak ada data untuk filter ini.</Card>;
}

function ListSkeleton() {
  return <Card className="space-y-2 p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</Card>;
}

function SkorCell({ r }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn('text-lg font-extrabold tabular-nums', tone(r.kategori_warna).text)}>{Math.round(r.total_skor)}</span>
      {r.kategori && <Badge warna={r.kategori_warna}>{r.kategori}</Badge>}
    </div>
  );
}

function TlCell({ r }) {
  if (!r.tl_total) return <span className="text-slate-400">–</span>;
  return r.tl_belum_selesai > 0
    ? <Badge warna="merah">{r.tl_belum_selesai} belum selesai</Badge>
    : <Badge warna="hijau">Selesai</Badge>;
}

const subArea = (r) => r.tipe_area + (r.tipe_area === 'Penunjang' && r.ceklis ? ` · ${r.ceklis}` : '');

function SupervisiList({ q, onOpen }) {
  if (q.isLoading) return <ListSkeleton />;
  if (q.error) return <ErrorState message={q.error.message} onRetry={q.refetch} />;
  const rows = q.data.data;
  if (!rows.length) return <Kosong />;

  return (
    <div className={cn('transition', q.isPlaceholderData && 'opacity-60')}>
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {['Waktu', 'Area', 'Petugas', 'Checker', 'Skor', 'Temuan', 'Tindak lanjut'].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} tabIndex={0} onClick={() => onOpen(r.id)}
                    onKeyDown={(e) => e.key === 'Enter' && onOpen(r.id)}
                    className="cursor-pointer transition hover:bg-brand-50/60 focus:bg-brand-50/60 focus:outline-none">
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="font-medium text-slate-800">{formatTgl(r.tanggal)}</div>
                    <div className="text-xs text-slate-500">{formatJam(r.waktu_supervisi)} · {r.shift}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{r.nama_area}</div>
                    <div className="text-xs text-slate-500">{subArea(r)}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{r.petugas}</td>
                  <td className="px-4 py-3 text-slate-700">{r.checker}</td>
                  <td className="px-4 py-3"><SkorCell r={r} /></td>
                  <td className="px-4 py-3 tabular-nums">{r.jumlah_temuan > 0 ? <b className="text-amber-600">{r.jumlah_temuan}</b> : <span className="text-slate-400">0</span>}</td>
                  <td className="px-4 py-3"><TlCell r={r} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="space-y-2.5 md:hidden">
        {rows.map((r) => (
          <button key={r.id} type="button" onClick={() => onOpen(r.id)}
                  className="block w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200/70 transition active:scale-[0.98]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-800">{r.nama_area}</p>
                <p className="text-xs text-slate-500">{subArea(r)}</p>
              </div>
              <SkorCell r={r} />
            </div>
            <p className="mt-2 text-sm text-slate-600">{r.petugas} · {r.checker}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{formatTgl(r.tanggal)}, {formatJam(r.waktu_supervisi)} · {r.shift}</span>
              {r.jumlah_temuan > 0 && <Badge warna="kuning">{r.jumlah_temuan} temuan</Badge>}
              {r.tl_total > 0 && <TlCell r={r} />}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function TindakLanjutList({ q, onOpen }) {
  if (q.isLoading) return <ListSkeleton />;
  if (q.error) return <ErrorState message={q.error.message} onRetry={q.refetch} />;
  const rows = q.data.data;
  if (!rows.length) return <Kosong />;

  return (
    <div className={cn('grid gap-3 transition md:grid-cols-2', q.isPlaceholderData && 'opacity-60')}>
      {rows.map((r) => {
        const st = STATUS_TL[r.status];
        return (
          <button key={r.id} type="button" onClick={() => onOpen(r.id)}
                  className="block rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200/70 transition hover:ring-brand-300 active:scale-[0.98]">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold text-slate-800">{r.nama_indikator}: {r.label_opsi}</p>
              <div className="flex shrink-0 gap-1.5">
                {r.terlambat === 1 && <Badge warna="merah">Terlambat</Badge>}
                <Badge warna={st.warna}>{st.label}</Badge>
              </div>
            </div>
            <p className="mt-1 text-sm text-slate-600">{r.nama_area}</p>
            <p className="mt-2 text-xs text-slate-500">
              {r.petugas} · {formatTgl(r.waktu_supervisi.slice(0, 10))} {formatJam(r.waktu_supervisi)}
            </p>
          </button>
        );
      })}
    </div>
  );
}

function KebersihanList({ q, onOpen }) {
  if (q.isLoading) return <ListSkeleton />;
  if (q.error) return <ErrorState message={q.error.message} onRetry={q.refetch} />;
  const rows = q.data.data;
  if (!rows.length) return <Kosong />;

  return (
    <div className={cn('grid gap-3 transition md:grid-cols-2', q.isPlaceholderData && 'opacity-60')}>
      {rows.map((r) => {
        const m = menuDariKode(r.menu);
        const Ikon = m?.ikon;
        const st = statusCs(r.menu, r.status);
        return (
          <button key={r.id} type="button" onClick={() => onOpen(r.id)}
                  className="flex items-start gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200/70 transition hover:ring-brand-300 active:scale-[0.98]">
            {Ikon && (
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white', m.gradien)}>
                <Ikon className="size-5" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="flex items-start justify-between gap-2">
                <span className="font-semibold text-slate-800">{r.judul}</span>
                {st && <Badge warna={st.warna}>{st.label}</Badge>}
              </span>
              <span className="mt-0.5 block text-xs text-slate-500">
                {m?.singkat ?? r.menu}{r.jenis_pembersihan && ` · ${labelJenis(r.jenis_pembersihan)}`}
                {r.nama_project && ` · ${r.lokasi}`}
              </span>
              <span className="mt-2 block text-sm text-slate-600">{r.petugas}{r.checker && <span className="text-slate-400"> · Checker: {r.checker}</span>}</span>
              <span className="mt-1 block text-xs text-slate-500">
                {formatTgl(r.tanggal)}, {formatJam(r.waktu_mulai)}
                {r.waktu_selesai && ` – ${formatJam(r.waktu_selesai)}`}
                {r.durasi_menit != null && ` · ${durasi(r.durasi_menit)}`}
                {r.jumlah_foto > 0 && ` · ${r.jumlah_foto} foto`}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function CsStat({ r, loading }) {
  const kotak = [
    ['Total pembersihan', r?.jumlah, 'text-slate-800'],
    ['Selesai', r?.selesai, 'text-emerald-600'],
    ['Belum foto sesudah', r?.proses, 'text-amber-600'],
  ];
  return (
    <div className="grid grid-cols-3 gap-3">
      {kotak.map(([label, n, warna]) => (
        <Card key={label} className="p-4">
          <p className="text-xs font-semibold text-slate-500">{label}</p>
          {loading ? <Skeleton className="mt-1 h-8 w-12" />
                   : <p className={cn('mt-1 text-2xl font-extrabold tabular-nums', warna)}>{n ?? 0}</p>}
        </Card>
      ))}
    </div>
  );
}

/* ---------- halaman ---------- */
export default function DashboardPage() {
  const auth = useAuth();
  const { f, tab, page, set, reset } = useFilters();
  const kategori = useKategori();
  const areaList = useAreaList();

  const [drawer, setDrawer] = useState(null);
  const [open, setOpen] = useState(false);
  const [gate, setGate] = useState(false);
  useEffect(() => { if (auth) setGate(false); }, [auth]);

  const buka = (d) => { setDrawer(d); setOpen(true); };
  const tutup = useCallback(() => setOpen(false), []);

  const baseParams = pick(f, ['dari', 'sampai', 'area_id', 'petugas_id']);
  const svParams = pick(f, ['dari', 'sampai', ...FILTER_KEYS]);
  const sumParams = tab === 'sv' ? svParams : baseParams;
  const keep = { placeholderData: keepPreviousData };

  const svList = useQuery({
    queryKey: ['supervisi', 'list', svParams, page],
    queryFn: () => api.get('/supervisi', { ...svParams, page, limit: LIMIT }),
    enabled: tab === 'sv', ...keep,
  });
  const svRingkasan = useQuery({
    queryKey: ['supervisi', 'ringkasan', baseParams],
    queryFn: () => api.get('/supervisi', { ...baseParams, page: 1, limit: 1 }),
    enabled: tab === 'tl', ...keep,
  });
  const tren = useQuery({
    queryKey: ['supervisi', 'tren', sumParams],
    queryFn: () => api.get('/supervisi/tren', sumParams), enabled: tab !== 'cs', ...keep,
  });
  const indikator = useQuery({
    queryKey: ['supervisi', 'indikator-temuan', sumParams],
    queryFn: () => api.get('/supervisi/indikator-temuan', sumParams), enabled: tab !== 'cs', ...keep,
  });
  const tlRingkasan = useQuery({
    queryKey: ['tl', 'ringkasan', baseParams],
    queryFn: () => api.get('/tindak-lanjut', { ...baseParams, page: 1, limit: 1 }), ...keep,
  });
  const tlList = useQuery({
    queryKey: ['tl', 'list', baseParams, f.status_tl, page],
    queryFn: () => api.get('/tindak-lanjut', { ...baseParams, status: f.status_tl, page, limit: LIMIT }),
    enabled: tab === 'tl', ...keep,
  });

  const csParams = { ...pick(f, ['dari', 'sampai', 'area_id', 'petugas_id', 'menu', 'q']), status: f.status_cs };
  const csList = useQuery({
    queryKey: ['kebersihan', 'list', csParams, page],
    queryFn: () => api.get('/kebersihan', { ...csParams, page, limit: LIMIT }),
    enabled: tab === 'cs', ...keep,
  });
  const csProses = useKebersihanProses();

  const aktifQ = tab === 'sv' ? svList : svRingkasan;
  const ringkasan = aktifQ.data?.ringkasan;
  const tl = tlRingkasan.data?.ringkasan;
  const tlBelum = tl ? tl.open + tl.proses : 0;
  const listData = ({ sv: svList, tl: tlList, cs: csList })[tab].data;
  const csR = csList.data?.ringkasan;
  const areaAktif = f.area_id && areaList.data?.find((a) => String(a.id) === f.area_id);

  const exportHref = `/api/supervisi/export?${new URLSearchParams(
    Object.entries(svParams).filter(([, v]) => v)
  ).toString()}`;

  const gantiHalaman = (p) => {
    set({ page: p === 1 ? '' : String(p) });
    document.getElementById('daftar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const chips = [
    ['', 'Semua', tl?.jumlah],
    ['OPEN', 'Open', tl?.open],
    ['PROSES', 'Proses', tl?.proses],
    ['SELESAI', 'Selesai', tl?.selesai],
  ];
  const perMenu = csR?.per_menu ?? {};
  const totalMenu = Object.values(perMenu).reduce((n, v) => n + v.jumlah, 0);
  const chipsMenu = [['', 'Semua menu', csR ? totalMenu : null], ...MENU_CS.map((m) => [m.kode, m.singkat, csR ? perMenu[m.kode]?.jumlah ?? 0 : null])];
  const labelStatus = f.menu === 'PROJECT' ? STATUS_PROJECT : STATUS_CS;
  const chipsStatusCs = [['', 'Semua status'], ['PROSES', labelStatus.PROSES.label], ['SELESAI', labelStatus.SELESAI.label]];
  const csTab = tab === 'cs';

  return (
    <div className="space-y-4">
      <FadeUp>
        <div className="mb-4 print:hidden"><TombolBeranda /></div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Dashboard Monitoring</h1>
            <p className="text-sm text-slate-500">Hasil supervisi kebersihan fasilitas umum</p>
          </div>
          {tab === 'sv' && (
            <a href={exportHref} className={btn('secondary')}><Download className="size-5" /> Export Excel</a>
          )}
        </div>
        {areaAktif && (
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand-600 py-1.5 pl-4 pr-1.5 text-sm font-semibold text-white shadow-md shadow-brand-600/25">
            Area: {areaAktif.nama_area}
            <button type="button" onClick={() => set({ area_id: '' })} aria-label="Hapus filter area"
                    className="grid size-6 place-items-center rounded-full bg-white/20 hover:bg-white/30">
              <X className="size-3.5" />
            </button>
          </div>
        )}
      </FadeUp>

      {!csTab && <ProgresHariIni />}
      <FilterPanel f={f} tab={tab} set={set} reset={reset} />
      {csTab ? <CsStat r={csR} loading={csList.isLoading} /> : (
        <>
          <StatCards ringkasan={ringkasan} tl={tl} kategori={kategori.data} loading={aktifQ.isLoading} />
          <div className="grid gap-4 lg:grid-cols-3">
            <TrenChart data={tren.data} kategori={kategori.data} loading={tren.isLoading} />
            <IndikatorTemuan data={indikator.data} loading={indikator.isLoading} />
          </div>
        </>
      )}

      <div id="daftar" className="scroll-mt-20 pt-2">
        <div className="mb-4 flex gap-1 rounded-2xl bg-slate-200/60 p-1">
          {[['sv', 'Supervisi'], ['tl', 'Tindak Lanjut'], ['cs', 'Kebersihan CS']].map(([k, label]) => (
            <button key={k} type="button" onClick={() => set({ tab: k === 'sv' ? '' : k })}
                    className={cn('flex-1 rounded-xl px-2 py-2.5 text-sm font-semibold transition sm:px-4',
                      tab === k ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-800')}>
              {label}
              {k === 'tl' && tlBelum > 0 && (
                <span className="ml-2 rounded-full bg-red-500 px-2 py-0.5 text-xs text-white">{tlBelum}</span>
              )}
              {k === 'cs' && csProses.data?.length > 0 && (
                <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-xs text-white">{csProses.data.length}</span>
              )}
            </button>
          ))}
        </div>

        {tab === 'tl' && (
          <div className="mb-4 flex flex-wrap gap-2">
            {chips.map(([val, label, n]) => (
              <button key={val} type="button" onClick={() => set({ status_tl: val })}
                      className={cn('rounded-full px-3.5 py-1.5 text-sm font-semibold transition active:scale-95',
                        f.status_tl === val ? 'bg-brand-600 text-white shadow-md shadow-brand-600/25' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}>
                {label}{n != null && <span className="ml-1.5 opacity-70">{n}</span>}
              </button>
            ))}
          </div>
        )}

        {csTab && (
          <div className="mb-4 space-y-2">
            {[[chipsMenu, 'menu'], [chipsStatusCs, 'status_cs']].map(([daftar, kunci]) => (
              <div key={kunci} className="flex flex-wrap gap-2">
                {daftar.map(([val, label, n]) => (
                  <button key={val} type="button" onClick={() => set({ [kunci]: val })}
                          className={cn('rounded-full px-3.5 py-1.5 text-sm font-semibold transition active:scale-95',
                            f[kunci] === val ? 'bg-brand-600 text-white shadow-md shadow-brand-600/25' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}>
                    {label}{n != null && <span className="ml-1.5 opacity-70">{n}</span>}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}

        {tab === 'sv' && <SupervisiList q={svList} onOpen={(id) => buka({ type: 'sv', id })} />}
        {tab === 'tl' && <TindakLanjutList q={tlList} onOpen={(id) => buka({ type: 'tl', id })} />}
        {csTab && <KebersihanList q={csList} onOpen={(id) => buka({ type: 'cs', id })} />}

        {listData && (
          <Pagination page={page} totalHalaman={listData.total_halaman} total={listData.total} onPage={gantiHalaman} />
        )}
      </div>

      <Drawer open={open} onClose={tutup} title={{ tl: 'Detail Tindak Lanjut', cs: 'Detail Pembersihan CS' }[drawer?.type] ?? 'Detail Supervisi'}>
        {drawer?.type === 'cs' && <KebersihanDetail key={`cs${drawer.id}`} id={drawer.id} onDeleted={tutup} />}
        {drawer?.type === 'sv' && (
          <SupervisiDetail key={`sv${drawer.id}`} id={drawer.id}
                           onOpenTL={(id) => buka({ type: 'tl', id })} onDeleted={tutup} />
        )}
        {drawer?.type === 'tl' && (
          <TindakLanjutDetail key={`tl${drawer.id}`} id={drawer.id}
                              onOpenSV={(id) => buka({ type: 'sv', id })} requestLogin={() => setGate(true)} />
        )}
      </Drawer>

      {/* di luar drawer agar posisi fixed tidak terpengaruh transform */}
      <AnimatePresence>
        {gate && !auth && (
          <CheckerGate key="gate" judul="Pilih nama checker untuk menindaklanjuti" onCancel={() => setGate(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}