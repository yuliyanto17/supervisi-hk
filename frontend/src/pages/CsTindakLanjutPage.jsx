import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, ChevronDown, Clock, MapPin, Search, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { usePetugas, useTindakLanjutCs, useTindakLanjutDetail } from '../lib/queries.js';
import { useFotos } from '../lib/hooks.js';
import { petugasTersimpan, simpanPetugas } from '../lib/kebersihan.js';
import { formatWaktu } from '../lib/format.js';
import { Badge, Button, Card, ErrorState, FadeUp, Field, Segmented, Select, Skeleton, Textarea, cn } from '../components/ui.jsx';
import Drawer from '../components/Drawer.jsx';
import FotoPicker from '../components/FotoPicker.jsx';
import Lightbox, { FotoGrid } from '../components/Lightbox.jsx';
import TombolMenuCs from '../components/TombolMenuCs.jsx';

const TIPE = [
  { kode: 'BANGSAL', label: 'Bangsal' },
  { kode: 'TOILET', label: 'Toilet Umum' },
  { kode: 'SELASAR', label: 'Selasar' },
  { kode: 'PENUNJANG', label: 'Penunjang' },
];
const labelTipe = (kode, nama) => TIPE.find((t) => t.kode === kode)?.label ?? nama;
const urutTipe = (kode) => { const i = TIPE.findIndex((t) => t.kode === kode); return i < 0 ? 99 : i; };

// Status untuk petugas CS: PROSES berarti sudah dilaporkan, menunggu dicek checker
const STATUS_CS = {
  OPEN: { label: 'Perlu diperbaiki', warna: 'merah' },
  PROSES: { label: 'Menunggu dicek', warna: 'kuning' },
  SELESAI: { label: 'Selesai', warna: 'hijau' },
};

export default function CsTindakLanjutPage() {
  const [status, setStatus] = useState('BELUM');
  const [tipe, setTipe] = useState('');
  const [cari, setCari] = useState('');
  const [pilih, setPilih] = useState(null);
  const q = useTindakLanjutCs(status);

  const semua = useMemo(() => q.data ?? [], [q.data]);
  const tipeAda = useMemo(
    () => [...new Map(semua.map((r) => [r.tipe_kode, r.tipe_area])).entries()].sort(([a], [b]) => urutTipe(a) - urutTipe(b)),
    [semua]);

  // kelompok: tipe area -> area -> temuan
  const kelompok = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    const perArea = new Map();
    for (const r of semua) {
      if (tipe && r.tipe_kode !== tipe) continue;
      if (kata && !r.nama_area.toLowerCase().includes(kata)) continue;
      if (!perArea.has(r.area_id)) perArea.set(r.area_id, { ...r, temuan: [] });
      perArea.get(r.area_id).temuan.push(r);
    }
    const perTipe = new Map();
    for (const a of perArea.values()) {
      if (!perTipe.has(a.tipe_kode)) perTipe.set(a.tipe_kode, { kode: a.tipe_kode, nama: a.tipe_area, area: [] });
      perTipe.get(a.tipe_kode).area.push(a);
    }
    return [...perTipe.values()].sort((a, b) => urutTipe(a.kode) - urutTipe(b.kode));
  }, [semua, tipe, cari]);
  const jumlahArea = kelompok.reduce((n, k) => n + k.area.length, 0);

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-8">
      <TombolMenuCs />
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Tindak Lanjut Temuan</h1>
        <p className="text-sm text-slate-500">Temuan dari supervisi. Perbaiki, lalu laporkan dengan foto sesudah diperbaiki.</p>
      </div>

      <Segmented value={status} onChange={(v) => { setStatus(v); setTipe(''); }} options={[
        { value: 'BELUM', label: 'Belum selesai' },
        { value: 'SELESAI', label: 'Selesai', sub: '14 hari terakhir' },
      ]} />

      {tipeAda.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {[['', 'Semua'], ...tipeAda.map(([k, n]) => [k, labelTipe(k, n)])].map(([k, label]) => (
            <button key={k || 'semua'} type="button" onClick={() => setTipe(k)}
                    className={cn('rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition',
                      tipe === k ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}>
              {label}
              <span className="ml-1.5 opacity-70">{semua.filter((r) => !k || r.tipe_kode === k).length}</span>
            </button>
          ))}
        </div>
      )}

      {semua.length > 0 && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari ruangan / area / bangsal…"
                 className="h-11 w-full rounded-xl bg-white pl-9 pr-3 text-sm outline-none ring-1 ring-slate-200 focus:ring-2 focus:ring-brand-500" />
        </div>
      )}

      {q.isLoading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : q.error ? (
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      ) : jumlahArea === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-8 text-center text-sm text-slate-500">
          <CheckCircle2 className="size-8 text-emerald-500" />
          {semua.length ? 'Tidak ada area yang cocok dengan pencarian.'
            : status === 'BELUM' ? 'Tidak ada temuan yang perlu diperbaiki. Kerja bagus!' : 'Belum ada temuan yang selesai dalam 14 hari terakhir.'}
        </Card>
      ) : (
        kelompok.map((k) => (
          <section key={k.kode} className="space-y-2">
            <h2 className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {labelTipe(k.kode, k.nama)} · {k.area.length} area
            </h2>
            {k.area.map((a, i) => (
              <KartuArea key={a.area_id} area={a} index={i} bukaAwal={jumlahArea <= 4} onPilih={setPilih} />
            ))}
          </section>
        ))
      )}

      <Drawer open={!!pilih} onClose={() => setPilih(null)} title="Detail temuan">
        {pilih && <DetailTemuan key={pilih} id={pilih} onSelesai={() => setPilih(null)} />}
      </Drawer>
    </div>
  );
}

/* ---------- satu area + daftar temuannya ---------- */
function KartuArea({ area, index, bukaAwal, onPilih }) {
  const [buka, setBuka] = useState(bukaAwal);
  const open = area.temuan.filter((t) => t.status === 'OPEN').length;
  const proses = area.temuan.filter((t) => t.status === 'PROSES').length;
  const telat = area.temuan.filter((t) => t.terlambat).length;

  return (
    <FadeUp delay={Math.min(index * 0.04, 0.3)}>
      <Card className="overflow-hidden">
        <button type="button" onClick={() => setBuka((b) => !b)} className="flex w-full items-center gap-3 p-4 text-left">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600"><MapPin className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-slate-800">{area.nama_area}</span>
            <span className="mt-0.5 flex flex-wrap gap-1.5 text-xs">
              {open > 0 && <span className="font-medium text-red-600">{open} perlu diperbaiki</span>}
              {proses > 0 && <span className="font-medium text-amber-600">{proses} menunggu dicek</span>}
              {telat > 0 && <span className="font-medium text-red-700">· {telat} lewat batas</span>}
              {!open && !proses && <span className="text-emerald-600">{area.temuan.length} selesai</span>}
            </span>
          </span>
          <ChevronDown className={cn('size-5 shrink-0 text-slate-400 transition', buka && 'rotate-180')} />
        </button>
        <AnimatePresence initial={false}>
          {buka && (
            <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                       className="divide-y divide-slate-100 overflow-hidden border-t border-slate-100">
              {area.temuan.map((t) => <BarisTemuan key={t.id} t={t} onPilih={onPilih} />)}
            </motion.ul>
          )}
        </AnimatePresence>
      </Card>
    </FadeUp>
  );
}

function BarisTemuan({ t, onPilih }) {
  const st = STATUS_CS[t.status];
  return (
    <li>
      <button type="button" onClick={() => onPilih(t.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
        <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg',
          t.status === 'OPEN' ? 'bg-red-50 text-red-600' : t.status === 'PROSES' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600')}>
          {t.status === 'SELESAI' ? <CheckCircle2 className="size-4" /> : t.status === 'PROSES' ? <Clock className="size-4" /> : <Wrench className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-800">{t.nama_indikator}: {t.label_opsi}</span>
          {t.catatan_indikator && <span className="block text-sm text-slate-600">{t.catatan_indikator}</span>}
          <span className="block text-xs text-slate-500">
            Ditemukan {formatWaktu(t.waktu_supervisi)} · {t.checker}
          </span>
          {t.batas_waktu && t.status !== 'SELESAI' && (
            <span className={cn('flex items-center gap-1 text-xs', t.terlambat ? 'font-semibold text-red-600' : 'text-slate-500')}>
              {t.terlambat ? <AlertTriangle className="size-3" /> : null} Batas {formatWaktu(t.batas_waktu)}
            </span>
          )}
          {t.lapor_pada && (
            <span className="block text-xs text-amber-700">Dilaporkan {t.lapor_petugas} · {formatWaktu(t.lapor_pada)}</span>
          )}
        </span>
        <Badge warna={st.warna} className="shrink-0">{st.label}</Badge>
      </button>
    </li>
  );
}

/* ---------- detail + form lapor ---------- */
function DetailTemuan({ id, onSelesai }) {
  const q = useTindakLanjutDetail(id);
  const [lihat, setLihat] = useState(null);
  if (q.isLoading) return <div className="space-y-3 p-5"><Skeleton className="h-24" /><Skeleton className="h-32" /></div>;
  if (q.error) return <div className="p-5"><ErrorState message={q.error.message} onRetry={q.refetch} /></div>;
  const d = q.data;
  const st = STATUS_CS[d.status];

  return (
    <div className="space-y-5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">{d.tipe_area} · {d.nama_area}</p>
          <h3 className="text-lg font-bold text-slate-800">{d.nama_indikator}: {d.label_opsi}</h3>
        </div>
        <Badge warna={st.warna} className="shrink-0">{st.label}</Badge>
      </div>
      {d.catatan_indikator && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{d.catatan_indikator}</p>}
      <p className="text-sm text-slate-500">
        Ditemukan {formatWaktu(d.waktu_supervisi)} oleh {d.checker}
        {d.batas_waktu && <> · batas {formatWaktu(d.batas_waktu)}</>}
      </p>

      {d.lapor_pada && (
        <div className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-inset ring-sky-200">
          <b>Dilaporkan sudah diperbaiki</b> oleh {d.lapor_petugas} · {formatWaktu(d.lapor_pada)}
          {d.lapor_catatan && <p className="mt-1 whitespace-pre-line">{d.lapor_catatan}</p>}
        </div>
      )}
      {d.status === 'SELESAI' && (
        <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
          Ditutup {d.ditutup_oleh && `oleh ${d.ditutup_oleh}`} · {formatWaktu(d.ditutup_pada)}
          {d.catatan_penyelesaian && <p className="mt-1 whitespace-pre-line">{d.catatan_penyelesaian}</p>}
        </div>
      )}

      <section>
        <h4 className="mb-2 font-bold text-slate-800">Foto saat supervisi</h4>
        <FotoGrid urls={d.foto_sebelum} onOpen={setLihat} />
      </section>
      {d.foto_sesudah.length > 0 && (
        <section>
          <h4 className="mb-2 font-bold text-slate-800">Foto sesudah diperbaiki</h4>
          <FotoGrid urls={d.foto_sesudah} onOpen={setLihat} />
        </section>
      )}

      {d.status !== 'SELESAI' && <FormLapor id={d.id} ulang={d.status === 'PROSES'} onSelesai={onSelesai} />}
      <Lightbox src={lihat} onClose={() => setLihat(null)} />
    </div>
  );
}

function FormLapor({ id, ulang, onSelesai }) {
  const qc = useQueryClient();
  const petugas = usePetugas();
  const [petugasId, setPetugasId] = useState(petugasTersimpan);
  const [catatan, setCatatan] = useState('');
  const [dicoba, setDicoba] = useState(false);
  const { fotos, add, remove } = useFotos();

  const kirim = useMutation({
    mutationFn: (fd) => api.post(`/tindak-lanjut/${id}/lapor`, fd),
    onSuccess: () => {
      simpanPetugas(petugasId);
      toast.success('Laporan terkirim. Checker akan memeriksa hasil perbaikan.');
      qc.invalidateQueries({ queryKey: ['tl'] });
      onSelesai();
    },
    onError: (e) => toast.error(e.message),
  });

  function submit() {
    setDicoba(true);
    if (!petugasId) return toast.error('Pilih nama petugas');
    if (!fotos.length) return toast.error('Foto sesudah diperbaiki wajib minimal 1');
    const fd = new FormData();
    fd.append('payload', JSON.stringify({ petugas_id: Number(petugasId), catatan: catatan.trim() || null }));
    fotos.forEach((f, n) => fd.append('foto', f.file, `perbaikan-${n + 1}.jpg`));
    kirim.mutate(fd);
  }

  return (
    <section className="space-y-4 border-t border-slate-100 pt-4">
      <h4 className="font-bold text-slate-800">{ulang ? 'Tambah laporan perbaikan' : 'Lapor sudah diperbaiki'}</h4>
      <Field label="Nama petugas" required error={dicoba && !petugasId ? 'Pilih nama petugas' : null}>
        <Select value={petugasId} onChange={(e) => setPetugasId(e.target.value)} disabled={petugas.isLoading}>
          <option value="">{petugas.isLoading ? 'Memuat…' : '— Pilih nama —'}</option>
          {petugas.data?.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
        </Select>
      </Field>
      <Field label="Foto sesudah diperbaiki" required>
        <FotoPicker fotos={fotos} onAdd={add} onRemove={remove}
                    error={dicoba && !fotos.length ? 'Foto wajib minimal 1' : null} />
      </Field>
      <Field label="Catatan" hint="Opsional">
        <Textarea rows={2} maxLength={500} value={catatan} onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: lantai sudah dipel ulang" />
      </Field>
      <Button size="lg" icon={Wrench} className="w-full" loading={kirim.isPending} onClick={submit}>Kirim laporan</Button>
    </section>
  );
}
