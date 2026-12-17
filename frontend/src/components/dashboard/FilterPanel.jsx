import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useAreaList, useCheckerList, useKategori, usePetugas, useShift, useTipeArea } from '../../lib/queries.js';
import { useDebounced } from '../../lib/hooks.js';
import { geserHari, ymd } from '../../lib/format.js';
import { Card, Select, cn } from '../ui.jsx';

const inputCls =
  'h-12 w-full rounded-xl bg-white px-4 text-base outline-none ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500';

const PRESET = [
  { label: 'Hari ini', range: () => [ymd(new Date()), ymd(new Date())] },
  { label: '7 hari', range: () => [ymd(geserHari(new Date(), -6)), ymd(new Date())] },
  { label: '30 hari', range: () => [ymd(geserHari(new Date(), -29)), ymd(new Date())] },
  {
    label: 'Bulan ini',
    range: () => { const n = new Date(); return [ymd(new Date(n.getFullYear(), n.getMonth(), 1)), ymd(n)]; },
  },
];

const KUNCI_LANJUTAN = ['area_id', 'petugas_id', 'shift_id', 'tipe_area_id', 'checker_id', 'kategori_id', 'ada_temuan', 'status_tl'];

function Sel({ label, value, onChange, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-500">{label}</span>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>{children}</Select>
    </label>
  );
}

function SearchBox({ initial, onChange }) {
  const [q, setQ] = useState(initial);
  const dq = useDebounced(q, 400);
  useEffect(() => { if (dq !== initial) onChange(dq); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
      <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={100}
             placeholder="Cari area, petugas, checker, catatan…" className={cn(inputCls, 'pl-12')} />
    </div>
  );
}

export default function FilterPanel({ f, tab, set, reset }) {
  const area = useAreaList();
  const petugas = usePetugas();
  const shift = useShift();
  const tipe = useTipeArea();
  const checker = useCheckerList();
  const kategori = useKategori();

  const sv = tab === 'sv';
  const cs = tab === 'cs';
  const kunci = sv ? KUNCI_LANJUTAN : cs ? ['area_id', 'petugas_id'] : ['area_id', 'petugas_id', 'status_tl'];
  const jumlahAktif = kunci.filter((k) => f[k]).length;
  const [buka, setBuka] = useState(jumlahAktif > 0);
  const [resetKey, setResetKey] = useState(0);
  const presetAktif = PRESET.find((p) => { const [a, b] = p.range(); return a === f.dari && b === f.sampai; });

  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        {PRESET.map((p) => (
          <button key={p.label} type="button"
                  onClick={() => { const [dari, sampai] = p.range(); set({ dari, sampai }); }}
                  className={cn('rounded-full px-3.5 py-1.5 text-sm font-semibold transition active:scale-95',
                    presetAktif === p ? 'bg-brand-600 text-white shadow-md shadow-brand-600/25' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-500">Dari tanggal</span>
          <input type="date" className={inputCls} value={f.dari} max={f.sampai}
                 onChange={(e) => e.target.value && set({ dari: e.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-500">Sampai tanggal</span>
          <input type="date" className={inputCls} value={f.sampai} min={f.dari}
                 onChange={(e) => e.target.value && set({ sampai: e.target.value })} />
        </label>
      </div>

      {(sv || cs) && <SearchBox key={resetKey} initial={f.q} onChange={(v) => set({ q: v })} />}

      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setBuka((b) => !b)}
                className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-brand-700">
          <SlidersHorizontal className="size-4" /> Filter lanjutan
          {jumlahAktif > 0 && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs text-white">{jumlahAktif}</span>}
        </button>
        <button type="button" onClick={() => { reset(); setResetKey((k) => k + 1); }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-red-600">
          <RotateCcw className="size-4" /> Reset
        </button>
      </div>

      <AnimatePresence initial={false}>
        {buka && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-4">
              <Sel label="Area" value={f.area_id} onChange={(v) => set({ area_id: v })}>
                <option value="">Semua area</option>
                {area.data?.map((a) => <option key={a.id} value={a.id}>{a.nama_area}</option>)}
              </Sel>
              <Sel label="Petugas" value={f.petugas_id} onChange={(v) => set({ petugas_id: v })}>
                <option value="">Semua petugas</option>
                {petugas.data?.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
              </Sel>
              {sv && (
                <>
                  <Sel label="Shift" value={f.shift_id} onChange={(v) => set({ shift_id: v })}>
                    <option value="">Semua shift</option>
                    {shift.data?.map((s) => <option key={s.id} value={s.id}>{s.nama}</option>)}
                  </Sel>
                  <Sel label="Tipe area" value={f.tipe_area_id} onChange={(v) => set({ tipe_area_id: v })}>
                    <option value="">Semua tipe</option>
                    {tipe.data?.map((t) => <option key={t.id} value={t.id}>{t.nama}</option>)}
                  </Sel>
                  <Sel label="Checker" value={f.checker_id} onChange={(v) => set({ checker_id: v })}>
                    <option value="">Semua checker</option>
                    {checker.data?.map((c) => <option key={c.id} value={c.id}>{c.nama_lengkap}</option>)}
                  </Sel>
                  <Sel label="Kategori skor" value={f.kategori_id} onChange={(v) => set({ kategori_id: v })}>
                    <option value="">Semua kategori</option>
                    {kategori.data?.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
                  </Sel>
                  <Sel label="Temuan" value={f.ada_temuan} onChange={(v) => set({ ada_temuan: v })}>
                    <option value="">Semua</option>
                    <option value="1">Ada temuan</option>
                    <option value="0">Tanpa temuan</option>
                  </Sel>
                </>
              )}
              {!cs && (
                <Sel label="Status tindak lanjut" value={f.status_tl} onChange={(v) => set({ status_tl: v })}>
                  <option value="">Semua status</option>
                  <option value="OPEN">Open</option>
                  <option value="PROSES">Proses</option>
                  <option value="SELESAI">Selesai</option>
                </Sel>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}