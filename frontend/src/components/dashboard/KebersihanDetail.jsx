import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, MapPin, Trash2, User, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.js';
import { useKebersihanDetail } from '../../lib/queries.js';
import { durasi, labelJenis, menuDariKode, statusCs } from '../../lib/kebersihan.js';
import { formatWaktu } from '../../lib/format.js';
import { Badge, Button, ErrorState, Skeleton, cn } from '../ui.jsx';
import Lightbox, { FotoGrid } from '../Lightbox.jsx';

export default function KebersihanDetail({ id, onDeleted }) {
  const auth = useAuth();
  const qc = useQueryClient();
  const [foto, setFoto] = useState(null);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const { data, isLoading, error, refetch } = useKebersihanDetail(id);

  const hapus = useMutation({
    mutationFn: () => api.delete(`/kebersihan/${id}`),
    onSuccess: () => {
      toast.success('Data pembersihan dihapus');
      qc.removeQueries({ queryKey: ['kebersihan', 'detail', String(id)] });
      qc.invalidateQueries({ queryKey: ['kebersihan'] });
      onDeleted();
    },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) {
    return <div className="space-y-4 p-5"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-28" /><Skeleton className="h-48" /></div>;
  }
  if (error) return <ErrorState message={error.message} onRetry={refetch} />;

  const m = menuDariKode(data.menu);
  const Ikon = m?.ikon ?? MapPin;
  const st = statusCs(data.menu, data.status);
  const bolehHapus = auth && ['ADMIN', 'SUPERVISOR'].includes(auth.user.role);

  return (
    <div className="space-y-5 p-5">
      <div className="flex items-center gap-3">
        <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md',
          m?.gradien ?? 'from-slate-500 to-slate-600')}>
          <Ikon className="size-6" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
            {m?.judul ?? data.menu}{data.tipe_area && ` · ${data.tipe_area}`}
          </p>
          <h3 className="text-xl font-bold leading-tight text-slate-800">{data.judul}</h3>
          {data.nama_project && <p className="flex items-center gap-1 text-sm text-slate-500"><MapPin className="size-3.5" /> {data.lokasi}</p>}
        </div>
      </div>

      <div className="space-y-1.5 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
        <div className="flex flex-wrap gap-1.5">
          {st && <Badge warna={st.warna}>{st.label}</Badge>}
          {data.jenis_pembersihan && <Badge warna="abu">{labelJenis(data.jenis_pembersihan)}</Badge>}
        </div>
        {data.tim.length > 1 ? (
          <div className="flex items-start gap-1.5">
            <User className="mt-0.5 size-4 shrink-0 text-slate-400" />
            <div>
              Petugas ({data.tim.length}):
              <ul className="mt-0.5 space-y-0.5">
                {data.tim.map((t) => (
                  <li key={t.id}><b className="text-slate-800">{t.nama}</b>{t.nip && <span className="text-slate-400"> · {t.nip}</span>}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="flex items-center gap-1.5">
            <User className="size-4 shrink-0 text-slate-400" /> Petugas: <b className="text-slate-800">{data.petugas}</b>
            {data.nip && <span className="text-slate-400">· {data.nip}</span>}
          </p>
        )}
        {data.checker && (
          <p className="flex items-center gap-1.5"><UserCheck className="size-4 shrink-0 text-slate-400" /> Checker: <b className="text-slate-800">{data.checker}</b></p>
        )}
        <p className="flex items-center gap-1.5"><Clock className="size-4 shrink-0 text-slate-400" /> Mulai {formatWaktu(data.waktu_mulai)}</p>
        {data.waktu_selesai && (
          <p className="flex items-center gap-1.5">
            <Check className="size-4 shrink-0 text-emerald-500" /> Selesai {formatWaktu(data.waktu_selesai)}
            {data.durasi_menit != null && <span className="text-slate-400">({durasi(data.durasi_menit)})</span>}
          </p>
        )}
      </div>

      {data.catatan && (
        <section>
          <h4 className="mb-1 font-bold text-slate-800">Catatan</h4>
          <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{data.catatan}</p>
        </section>
      )}

      <section>
        <h4 className="mb-2 font-bold text-slate-800">Foto sebelum</h4>
        <FotoGrid urls={data.foto_sebelum.map((f) => f.url)} onOpen={setFoto} />
      </section>
      <section>
        <h4 className="mb-2 font-bold text-slate-800">Foto sesudah</h4>
        {data.status === 'PROSES' && !data.foto_sesudah.length
          ? <p className="text-sm text-amber-600">Petugas belum mengunggah foto sesudah.</p>
          : <FotoGrid urls={data.foto_sesudah.map((f) => f.url)} onOpen={setFoto} />}
      </section>

      {bolehHapus && (
        <section className="border-t border-slate-100 pt-4">
          {konfirmasi ? (
            <div className="space-y-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">
              <p>Hapus data pembersihan ini?</p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setKonfirmasi(false)}>Batal</Button>
                <Button size="sm" className="!bg-red-600 !bg-none" loading={hapus.isPending} onClick={() => hapus.mutate()}>
                  Ya, hapus
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" size="sm" icon={Trash2} className="text-red-600 hover:bg-red-50" onClick={() => setKonfirmasi(true)}>
              Hapus data
            </Button>
          )}
        </section>
      )}

      <Lightbox src={foto} onClose={() => setFoto(null)} />
    </div>
  );
}
