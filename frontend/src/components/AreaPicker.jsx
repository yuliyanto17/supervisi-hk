import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, MapPin, Plus, Search } from 'lucide-react';
import { useAreaList, useAreaTersupervisi } from '../lib/queries';

const URUTAN = ['selasar', 'penunjang', 'toilet'];
const urut = (n) => { const i = URUTAN.indexOf(String(n).toLowerCase()); return i < 0 ? 99 : i; };
const grupDari = (a) => a.tipe_area || a.tipe_area_nama || a.tipe_nama || 'Lainnya';

// tipeId: tampilkan hanya area dengan tipe tersebut (dipakai di /input/:jenis)
// onTambah(namaDicari): bila diisi, muncul tombol "Tambah area baru" di bawah daftar
export default function AreaPicker({ value, onChange, shiftId, tipeId, defaultBuka = false, onTambah }) {
  const [buka, setBuka] = useState(defaultBuka);
  const [cari, setCari] = useState('');
  const { data: semua = [], isLoading } = useAreaList();
  const areas = useMemo(
    () => (tipeId ? semua.filter((a) => a.tipe_area_id === tipeId) : semua), [semua, tipeId]);
  const { data: sudah = [] } = useAreaTersupervisi(shiftId);

  const sudahMap = useMemo(() => new Map(sudah.map((s) => [s.area_id, s.jumlah])), [sudah]);
  const terpilih = areas.find((a) => a.id === value);
  const jumlahSudah = areas.filter((a) => sudahMap.has(a.id)).length;

  const grup = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const m = new Map();
    for (const a of areas) {
      if (q && !`${a.nama_area} ${a.kode_area}`.toLowerCase().includes(q)) continue;
      const g = grupDari(a);
      if (!m.has(g)) m.set(g, []);
      m.get(g).push(a);
    }
    return [...m.entries()].sort(([x], [y]) => urut(x) - urut(y));
  }, [areas, cari]);

  const pilih = (a) => { onChange(a); setBuka(false); setCari(''); };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button type="button" onClick={() => setBuka((b) => !b)}
        className="flex w-full items-center gap-3 p-4 text-left">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
          <MapPin className="h-5 w-5" />
        </span>
        <span className="flex-1">
          <span className="block text-xs text-slate-500">Area yang disupervisi</span>
          <span className="block font-semibold text-slate-900">
            {isLoading ? 'Memuat…' : terpilih ? terpilih.nama_area : 'Pilih area'}
          </span>
        </span>
        <ChevronDown className={`h-5 w-5 text-slate-400 transition ${buka ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence initial={false}>
        {buka && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-slate-100">
            <div className="p-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari area…"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-sky-400" />
              </div>
              <p className="mt-2 px-1 text-xs text-slate-500">
                {jumlahSudah} dari {areas.length} area sudah dicek pada shift ini
              </p>
              <div className="mt-2 max-h-80 overflow-y-auto">
                {grup.length === 0 && <p className="p-4 text-center text-sm text-slate-400">Area tidak ditemukan</p>}
                {grup.map(([nama, daftar]) => (
                  <div key={nama} className="mb-2">
                    <p className="sticky top-0 bg-white px-1 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{nama}</p>
                    {daftar.map((a) => {
                      const n = sudahMap.get(a.id);
                      return (
                        <button key={a.id} type="button" onClick={() => pilih(a)}
                          className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-slate-50 ${a.id === value ? 'bg-sky-50 font-semibold text-sky-700' : 'text-slate-700'}`}>
                          <span className="flex-1">{a.nama_area}</span>
                          {n ? (
                            <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                              <Check className="h-3 w-3" /> {n > 1 ? `${n}×` : 'Sudah'}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
              {onTambah && (
                <button type="button" onClick={() => onTambah(cari.trim())}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-sky-300 py-2.5 text-sm font-semibold text-sky-700 transition hover:bg-sky-50">
                  <Plus className="h-4 w-4" /> {cari.trim() && grup.length === 0 ? `Tambah "${cari.trim()}"` : 'Tambah area baru'}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}