import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.js';
import { useFotos } from '../../lib/hooks.js';
import { STATUS_TL } from '../../lib/status.js';
import { formatWaktu } from '../../lib/format.js';
import { Badge, Button, ErrorState, Field, Segmented, Skeleton, Textarea } from '../ui.jsx';
import FotoPicker from '../FotoPicker.jsx';
import Lightbox, { FotoGrid } from '../Lightbox.jsx';

function Baris({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{children}</dd>
    </div>
  );
}

export default function TindakLanjutDetail({ id, onOpenSV, requestLogin }) {
  const auth = useAuth();
  const qc = useQueryClient();
  const { fotos, add, remove, clear } = useFotos();
  const [lihat, setLihat] = useState(null);
  const [form, setForm] = useState(false);
  const [status, setStatus] = useState('SELESAI');
  const [catatan, setCatatan] = useState('');
  const [dicoba, setDicoba] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['tl', 'detail', id],
    queryFn: () => api.get(`/tindak-lanjut/${id}`),
  });

  const kirim = useMutation({
    mutationFn: (fd) => api.patch(`/tindak-lanjut/${id}`, fd),
    onSuccess: (res) => {
      toast.success(res.status === 'SELESAI' ? 'Temuan ditutup' : 'Status diperbarui');
      clear(); setCatatan(''); setForm(false); setDicoba(false);
      qc.invalidateQueries({ queryKey: ['tl'] });
      qc.invalidateQueries({ queryKey: ['supervisi'] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) return <div className="space-y-4 p-5"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;
  if (error) return <ErrorState message={error.message} onRetry={refetch} />;

  const st = STATUS_TL[data.status];
  const totalSesudah = fotos.length + data.foto_sesudah.length;
  const perluFoto = dicoba && status === 'SELESAI' && totalSesudah < 1;

  function submit() {
    setDicoba(true);
    if (status === 'SELESAI' && totalSesudah < 1) return;
    const fd = new FormData();
    fd.append('status', status);
    if (catatan.trim()) fd.append('catatan_penyelesaian', catatan.trim());
    fotos.forEach((f, n) => fd.append('foto', f.file, `sesudah-${n + 1}.jpg`));
    kirim.mutate(fd);
  }

  return (
    <div className="space-y-5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Temuan</p>
          <h3 className="text-xl font-bold text-slate-800">{data.nama_indikator}: {data.label_opsi}</h3>
          <p className="text-slate-600">{data.nama_area}</p>
        </div>
        <Badge warna={st.warna} className="shrink-0 px-3 py-1 text-sm">{st.label}</Badge>
      </div>

      {data.uraian_temuan && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{data.uraian_temuan}</p>}

      {data.lapor_pada && (
        <div className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-inset ring-sky-200">
          <b>Petugas CS melapor sudah diperbaiki</b>: {data.lapor_petugas} · {formatWaktu(data.lapor_pada)}
          {data.lapor_catatan && <p className="mt-1 whitespace-pre-line">{data.lapor_catatan}</p>}
          {data.status !== 'SELESAI' && <p className="mt-1 text-xs text-sky-700">Periksa foto sesudah perbaikan, lalu tutup temuan bila sudah sesuai.</p>}
        </div>
      )}

      <dl className="divide-y divide-slate-100 rounded-2xl px-4 ring-1 ring-slate-200">
        <Baris label="Petugas">{data.petugas}</Baris>
        <Baris label="Ditemukan">{formatWaktu(data.waktu_supervisi)}</Baris>
        <Baris label="Checker">{data.checker}</Baris>
        {data.batas_waktu && <Baris label="Batas waktu">{formatWaktu(data.batas_waktu)}</Baris>}
        {data.ditutup_pada && <Baris label="Ditutup">{formatWaktu(data.ditutup_pada)}{data.ditutup_oleh && ` · ${data.ditutup_oleh}`}</Baris>}
      </dl>

      <button type="button" onClick={() => onOpenSV(data.supervisi_id)}
              className="text-sm font-semibold text-brand-700 hover:underline">
        Lihat supervisi asal →
      </button>

      {data.catatan_penyelesaian && (
        <section>
          <h4 className="mb-1 font-bold text-slate-800">Catatan penyelesaian</h4>
          <p className="whitespace-pre-line rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{data.catatan_penyelesaian}</p>
        </section>
      )}

      <section>
        <h4 className="mb-2 font-bold text-slate-800">Foto sebelum <span className="text-xs font-normal text-slate-400">(bukti supervisi)</span></h4>
        <FotoGrid urls={data.foto_sebelum} onOpen={setLihat} />
      </section>
      <section>
        <h4 className="mb-2 font-bold text-slate-800">Foto sesudah perbaikan</h4>
        <FotoGrid urls={data.foto_sesudah} onOpen={setLihat} />
      </section>

      {data.status !== 'SELESAI' && (
        <section className="border-t border-slate-100 pt-4">
          {!form ? (
            <Button size="lg" icon={Wrench} className="w-full"
                    onClick={() => (auth ? setForm(true) : requestLogin())}>
              Tindak lanjuti
            </Button>
          ) : (
            <div className="space-y-4">
              <Field label="Status">
                <Segmented value={status} onChange={setStatus} options={[
                  { value: 'PROSES', label: 'Sedang diproses', sub: 'Belum selesai' },
                  { value: 'SELESAI', label: 'Selesai', sub: 'Foto sesudah wajib' },
                ]} />
              </Field>
              <Field label="Catatan penyelesaian" hint="Opsional">
                <Textarea rows={3} maxLength={500} value={catatan} onChange={(e) => setCatatan(e.target.value)}
                          placeholder="Contoh: lantai sudah dipel ulang" />
              </Field>
              <Field label={`Foto sesudah perbaikan${status === 'SELESAI' ? ' *' : ''}`}>
                <FotoPicker fotos={fotos} onAdd={add} onRemove={remove}
                            hint={data.foto_sesudah.length ? 'Sudah ada foto sesudah, tambahan opsional' : 'Wajib minimal 1 foto untuk menutup temuan'}
                            error={perluFoto ? 'Foto sesudah wajib untuk menutup temuan' : null} />
              </Field>
              <div className="flex gap-2">
                <Button variant="secondary" className="flex-1" onClick={() => { setForm(false); clear(); }}>Batal</Button>
                <Button className="flex-1" loading={kirim.isPending} onClick={submit}>
                  {status === 'SELESAI' ? 'Tutup temuan' : 'Simpan'}
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      <Lightbox src={lihat} onClose={() => setLihat(null)} />
    </div>
  );
}