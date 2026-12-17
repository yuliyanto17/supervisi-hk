import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Camera, Check, Clock, MapPin, Plus, User, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { useKebersihanDetail } from '../lib/queries.js';
import { CS_BASE, durasi, labelJenis, menuDariKode, statusCs } from '../lib/kebersihan.js';
import { formatWaktu } from '../lib/format.js';
import { Badge, Button, Card, ErrorState, Field, Skeleton, Textarea, btn, cn } from '../components/ui.jsx';
import FotoPicker from '../components/FotoPicker.jsx';
import Lightbox, { FotoGrid } from '../components/Lightbox.jsx';

export default function CsSelesaiPage() {
  const { id } = useParams();
  const q = useKebersihanDetail(id);
  const [lihat, setLihat] = useState(null);
  const [selesai, setSelesai] = useState(false);

  if (q.isLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-28" /><Skeleton className="h-40" /><Skeleton className="h-40" />
      </div>
    );
  }
  if (q.error) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <ErrorState message={q.error.message} onRetry={q.error.status === 404 ? undefined : q.refetch} />
        <Link to={CS_BASE} className={btn('secondary', 'md', 'w-full')}>Kembali ke menu CS</Link>
      </div>
    );
  }

  const d = q.data;
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-8">
      {selesai
        ? <Sukses d={d} />
        : d.status === 'SELESAI'
          ? <Ringkasan d={d} onLihat={setLihat} />
          : <FormSesudah d={d} onLihat={setLihat} onSelesai={() => setSelesai(true)} />}
      <Lightbox src={lihat} onClose={() => setLihat(null)} />
    </div>
  );
}

/* ---------- kartu info pekerjaan ---------- */
function Info({ d }) {
  const m = menuDariKode(d.menu);
  const Ikon = m?.ikon ?? MapPin;
  const st = statusCs(d.menu, d.status);
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md',
          m?.gradien ?? 'from-slate-500 to-slate-600')}>
          <Ikon className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-500">{m?.judul ?? d.menu}{d.jenis_pembersihan && ` · ${labelJenis(d.jenis_pembersihan)}`}</p>
          <p className="font-semibold leading-tight text-slate-800">{d.judul}</p>
          {d.nama_project && <p className="text-xs text-slate-500">{d.lokasi}</p>}
        </div>
        {st && <Badge warna={st.warna}>{st.label}</Badge>}
      </div>
      <div className="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
        <p className="flex items-center gap-2"><User className="size-4 shrink-0 text-slate-400" /> {d.petugas}</p>
        {d.checker && <p className="flex items-center gap-2"><UserCheck className="size-4 shrink-0 text-slate-400" /> Checker: {d.checker}</p>}
        <p className="flex items-center gap-2">
          <Clock className="size-4 text-slate-400" /> Mulai {formatWaktu(d.waktu_mulai)}
        </p>
        {d.waktu_selesai && (
          <p className="flex items-center gap-2 sm:col-span-2">
            <Check className="size-4 text-emerald-500" /> Selesai {formatWaktu(d.waktu_selesai)}
            {d.durasi_menit != null && <span className="text-slate-400">({durasi(d.durasi_menit)})</span>}
          </p>
        )}
      </div>
    </Card>
  );
}

function SeksiFoto({ judul, foto, onLihat }) {
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="mb-3 font-bold text-slate-800">{judul} <span className="text-sm font-normal text-slate-400">({foto.length})</span></h2>
      <FotoGrid urls={foto.map((f) => f.url)} onOpen={onLihat} />
    </Card>
  );
}

/* ---------- langkah 2: foto sesudah ---------- */
function FormSesudah({ d, onLihat, onSelesai }) {
  const qc = useQueryClient();
  const [fotos, setFotos] = useState([]);
  const [catatan, setCatatan] = useState(d.catatan ?? '');
  const [dicoba, setDicoba] = useState(false);

  const fotosRef = useRef(fotos);
  fotosRef.current = fotos;
  useEffect(() => () => fotosRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  const tambahFoto = (items) => setFotos((p) => [...p, ...items].slice(0, 5));
  const hapusFoto = (id) => setFotos((p) => {
    const f = p.find((x) => x.id === id);
    if (f) URL.revokeObjectURL(f.url);
    return p.filter((x) => x.id !== id);
  });

  const kirim = useMutation({
    mutationFn: (fd) => api.post(`/kebersihan/${d.id}/selesai`, fd),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['kebersihan'] });
      toast.success('Pekerjaan selesai tersimpan');
      onSelesai();
    },
    onError: (e) => {
      toast.error(e.message);
      // sudah diselesaikan dari HP lain -> muat ulang supaya tampil ringkasannya
      if (e.status === 409) qc.invalidateQueries({ queryKey: ['kebersihan'] });
    },
  });

  function simpan() {
    setDicoba(true);
    if (!fotos.length) {
      toast.error('Foto sesudah wajib minimal 1');
      document.getElementById('cs-foto-sesudah')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const fd = new FormData();
    fd.append('payload', JSON.stringify({ catatan: catatan.trim() || null }));
    fotos.forEach((f, n) => fd.append('foto', f.file, `sesudah-${n + 1}.jpg`));
    kirim.mutate(fd);
  }

  return (
    <>
      <Link to={CS_BASE} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        ← Menu CS
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-800">{d.menu === 'PROJECT' ? 'Update project ke Done' : 'Selesaikan pembersihan'}</h1>
        <p className="text-sm text-slate-500">Langkah 2 dari 2 · foto sesudah dibersihkan</p>
      </div>

      <Info d={d} />
      <SeksiFoto judul="Foto sebelum" foto={d.foto_sebelum} onLihat={onLihat} />

      <Card id="cs-foto-sesudah" className="p-4 sm:p-5">
        <h2 className="mb-3 flex items-center gap-2 font-bold text-slate-800">
          <Camera className="size-5 text-brand-600" /> Foto sesudah dibersihkan <span className="text-red-500">*</span>
        </h2>
        <FotoPicker fotos={fotos} onAdd={tambahFoto} onRemove={hapusFoto}
                    error={dicoba && !fotos.length ? 'Foto sesudah wajib minimal 1' : null}
                    hint="Minimal 1, maksimal 5 foto kondisi setelah dibersihkan" />
      </Card>

      <Card className="p-4 sm:p-5">
        <Field label="Catatan (opsional)">
          <Textarea rows={3} maxLength={500} value={catatan} onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Misal: tisu habis, kran bocor" />
        </Field>
      </Card>

      <Button size="lg" className="w-full" onClick={simpan} loading={kirim.isPending}>
        {d.menu === 'PROJECT' ? 'Update status ke Done' : 'Selesai'}
      </Button>
    </>
  );
}

/* ---------- sudah selesai (dibuka lagi dari link) ---------- */
function Ringkasan({ d, onLihat }) {
  return (
    <>
      <Link to={CS_BASE} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        ← Menu CS
      </Link>
      <h1 className="text-xl font-bold text-slate-800">Pembersihan selesai</h1>
      <Info d={d} />
      <SeksiFoto judul="Foto sebelum" foto={d.foto_sebelum} onLihat={onLihat} />
      <SeksiFoto judul="Foto sesudah" foto={d.foto_sesudah} onLihat={onLihat} />
      {d.catatan && <Card className="p-4 text-sm text-slate-600"><b className="text-slate-800">Catatan:</b> {d.catatan}</Card>}
    </>
  );
}

function Sukses({ d }) {
  return (
    <div className="mx-auto max-w-md space-y-3">
      <Card className="p-8 text-center">
        <motion.div
          initial={{ scale: 0 }} animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14 }}
          className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/40"
        >
          <Check className="size-9" strokeWidth={3} />
        </motion.div>
        <h1 className="mt-4 text-2xl font-bold text-slate-800">Terima kasih!</h1>
        <p className="mt-1 text-slate-500">{d.menu === 'PROJECT' ? `Project ${d.judul} selesai (Done).` : `Pembersihan ${d.lokasi} tersimpan.`}</p>
      </Card>
      <Link to={CS_BASE} className={btn('primary', 'lg', 'w-full')}><Plus className="size-5" /> Input lagi</Link>
    </div>
  );
}
