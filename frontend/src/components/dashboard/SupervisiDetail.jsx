import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Trash2, User } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.js';
import { STATUS_TL } from '../../lib/status.js';
import { formatWaktu } from '../../lib/format.js';
import { Badge, Button, ErrorState, Skeleton } from '../ui.jsx';
import SkorRing from '../SkorRing.jsx';
import Lightbox, { FotoGrid } from '../Lightbox.jsx';

export default function SupervisiDetail({ id, onOpenTL, onDeleted }) {
  const auth = useAuth();
  const qc = useQueryClient();
  const [foto, setFoto] = useState(null);
  const [konfirmasi, setKonfirmasi] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['supervisi', 'detail', id],
    queryFn: () => api.get(`/supervisi/${id}`),
  });

  const hapus = useMutation({
    mutationFn: () => api.delete(`/supervisi/${id}`),
    onSuccess: () => {
      toast.success('Supervisi dihapus');
      qc.removeQueries({ queryKey: ['supervisi', 'detail', id] });
      ['supervisi', 'tl', 'progres', 'scan'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      onDeleted();
    },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) {
    return <div className="space-y-4 p-5"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-36" /><Skeleton className="h-48" /></div>;
  }
  if (error) return <ErrorState message={error.message} onRetry={refetch} />;

  const bolehKelola = auth && (auth.user.role === 'ADMIN' || Number(auth.user.id) === Number(data.supervisor_id));

  return (
    <div className="space-y-5 p-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
          {data.kode_area} · {data.tipe_area}{data.ceklis && ` · Ceklis ${data.ceklis}`}
        </p>
        <h3 className="text-xl font-bold text-slate-800">{data.nama_area}</h3>
      </div>

      <div className="flex items-center gap-4 rounded-2xl bg-slate-50 p-4">
        <div className="w-28 shrink-0"><SkorRing value={Number(data.total_skor)} warna={data.kategori_warna} size={112} /></div>
        <div className="min-w-0 space-y-1.5 text-sm text-slate-600">
          {data.kategori && <Badge warna={data.kategori_warna}>{data.kategori}</Badge>}
          <p className="flex items-center gap-1.5"><Clock className="size-4 shrink-0 text-slate-400" />{formatWaktu(data.waktu_supervisi)} · {data.shift}</p>
          <p className="flex items-center gap-1.5"><User className="size-4 shrink-0 text-slate-400" />Petugas: <b className="text-slate-800">{data.petugas}</b></p>
          <p className="pl-5.5">Checker: {data.checker}</p>
        </div>
      </div>

      <section>
        <h4 className="mb-2 font-bold text-slate-800">Hasil penilaian</h4>
        <ul className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
          {data.detail.map((d) => {
            const warna = d.opsi_id == null ? 'abu' : d.is_temuan ? 'merah' : 'hijau';
            const st = d.tl_status ? STATUS_TL[d.tl_status] : null;
            return (
              <li key={d.id} className="p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-800">{d.nama_indikator}</span>
                  <Badge warna={warna}>{d.label_opsi ?? 'Tidak ada'}</Badge>
                </div>
                {d.is_temuan && (d.catatan || st) && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                    {d.catatan && <span className="text-slate-600">“{d.catatan}”</span>}
                    {st && d.tl_id && (
                      <button type="button" onClick={() => onOpenTL(d.tl_id)} className="inline-flex items-center gap-2">
                        <Badge warna={st.warna}>{st.label}</Badge>
                        <span className="font-semibold text-brand-700 hover:underline">Lihat tindak lanjut</span>
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {data.catatan && (
        <section>
          <h4 className="mb-1 font-bold text-slate-800">Catatan</h4>
          <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{data.catatan}</p>
        </section>
      )}

      <section>
        <h4 className="mb-2 font-bold text-slate-800">Foto bukti</h4>
        <FotoGrid urls={data.foto.map((f) => f.url)} onOpen={setFoto} />
      </section>

      {bolehKelola && (
        <section className="border-t border-slate-100 pt-4">
          {konfirmasi ? (
            <div className="space-y-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">
              <p>Hapus supervisi ini? Temuan terkait juga hilang dari daftar tindak lanjut.</p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setKonfirmasi(false)}>Batal</Button>
                <Button size="sm" className="!bg-red-600 !bg-none" loading={hapus.isPending} onClick={() => hapus.mutate()}>
                  Ya, hapus
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" size="sm" icon={Trash2} className="text-red-600 hover:bg-red-50" onClick={() => setKonfirmasi(true)}>
              Hapus supervisi
            </Button>
          )}
        </section>
      )}

      <Lightbox src={foto} onClose={() => setFoto(null)} />
    </div>
  );
}