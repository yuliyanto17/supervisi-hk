import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { setAuth } from '../lib/auth.js';
import { Button, Skeleton, Spinner } from './ui.jsx';

/**
 * Pilih nama checker.
 * - open      : tampil/tidak (default true, untuk pemakaian lama yang dibungkus kondisi)
 * - onCancel / onClose : tombol "Batal" menutup dialog
 * - backTo    : bila tidak ada onCancel/onClose, "Batal" menjadi link ke alamat ini
 * - onSelesai : dipanggil setelah checker berhasil dipilih
 */
export default function CheckerGate({
  open = true, backTo = '/', batalLabel = 'Batal, kembali',
  onCancel, onClose, onSelesai, judul = 'Siapa yang melakukan supervisi?',
}) {
  const tutup = onCancel ?? onClose;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['checker'],
    queryFn: () => api.get('/auth/checker'),
    enabled: open,
  });
  const [pilih, setPilih] = useState(null);
  const [pin, setPin] = useState('');

  const masuk = useMutation({
    mutationFn: (v) => api.post('/auth/checker', v),
    onSuccess: (res) => {
      setAuth(res);
      setPilih(null);
      setPin('');
      toast.success(`Halo, ${res.user.nama}`);
      onSelesai?.(res);
    },
    onError: (e) => toast.error(e.message),
  });

  if (!open) return null;

  const klik = (u) => {
    if (u.butuh_pin) {
      setPilih(u);
      setPin('');
    } else {
      masuk.mutate({ user_id: u.id });
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    >
      <motion.div
        initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
        transition={{ type: 'spring', damping: 26, stiffness: 300 }}
        className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <h2 className="text-xl font-bold text-slate-800">{judul}</h2>
        <p className="mt-1 text-sm text-slate-500">Pilih nama Anda sebagai checker. Sesi berlaku 12 jam.</p>

        {pilih ? (
          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (pin) masuk.mutate({ user_id: pilih.id, pin });
            }}
          >
            <p className="text-sm font-medium text-slate-700">Masukkan PIN untuk <b>{pilih.nama_lengkap}</b></p>
            <input
              autoFocus type="password" inputMode="numeric" autoComplete="off" maxLength={20}
              value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN"
              className="h-14 w-full rounded-xl px-4 text-center text-2xl tracking-[0.4em] outline-none ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500"
            />
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setPilih(null)}>Kembali</Button>
              <Button type="submit" className="flex-1" loading={masuk.isPending} disabled={!pin}>Masuk</Button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-2.5">
            {isLoading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}
            {error && (
              <div className="rounded-xl bg-red-50 p-4 text-center text-sm text-red-700">
                {error.message}
                <button onClick={refetch} className="ml-2 font-semibold underline">Coba lagi</button>
              </div>
            )}
            {data?.length === 0 && (
              <p className="rounded-xl bg-amber-50 p-4 text-center text-sm text-amber-800">
                Belum ada checker. Hubungi admin.
              </p>
            )}
            {data?.map((u) => {
              const loading = masuk.isPending && masuk.variables?.user_id === u.id;
              return (
                <button
                  key={u.id} type="button" disabled={masuk.isPending} onClick={() => klik(u)}
                  className="flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-slate-200 transition hover:bg-brand-50 hover:ring-brand-300 active:scale-[0.98] disabled:opacity-60"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-lg font-bold text-white">
                    {u.nama_lengkap.charAt(0).toUpperCase()}
                  </span>
                  <span className="flex-1 font-semibold text-slate-800">{u.nama_lengkap}</span>
                  {loading ? <Spinner className="text-brand-600" /> : <ChevronRight className="size-5 text-slate-400" />}
                </button>
              );
            })}
          </div>
        )}

        {tutup ? (
          <button type="button" onClick={tutup}
                  className="mt-4 block w-full text-center text-sm font-medium text-slate-500 hover:text-slate-700">
            Batal
          </button>
        ) : (
          <Link to={backTo} className="mt-4 block text-center text-sm font-medium text-slate-500 hover:text-slate-700">
            {batalLabel}
          </Link>
        )}
      </motion.div>
    </motion.div>
  );
}