import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart3, ClipboardCheck, ExternalLink, LayoutDashboard, Sparkles, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import CheckerGate from '../components/CheckerGate';
import PerluCekCs from '../components/PerluCekCs';
import { useAuth } from '../lib/auth';
import { useLookerUrl } from '../lib/queries';

const NAMA_RS = import.meta.env.VITE_NAMA_RS || 'Rumah Sakit';

function Kartu({ to, onClick, ikon: Ikon, judul, deskripsi, gradien, aksi, index }) {
  const kelas = 'flex w-full items-center gap-4 rounded-3xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:shadow-md active:scale-[.98]';
  const isi = (
    <>
      <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg ${gradien}`}>
        <Ikon className="h-7 w-7" />
      </span>
      <span className="flex-1">
        <span className="block text-lg font-semibold text-slate-900">{judul}</span>
        <span className="block text-sm text-slate-500">{deskripsi}</span>
      </span>
      {aksi}
    </>
  );
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.07 }}>
      {to ? <Link to={to} className={kelas}>{isi}</Link>
          : <button type="button" onClick={onClick} className={kelas}>{isi}</button>}
    </motion.div>
  );
}

export default function BerandaPage() {
  // useAuth() bernilai null jika belum memilih checker -> jangan di-destructure langsung
  const auth = useAuth();
  const checker = auth?.user ?? null;
  const [gate, setGate] = useState(false);
  const [dariLooker, setDariLooker] = useState(false);
  const looker = useLookerUrl(!!checker);
  const url = looker.data?.url;

  const bukaLooker = () => {
    if (!checker) { setDariLooker(true); setGate(true); return; }
    if (looker.isLoading) { toast.info('Memuat tautan, coba lagi sebentar'); return; }
    if (!url) { toast.error('Link Looker belum diatur oleh admin'); return; }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center">
          <img src="/logo.png" alt="" className="h-16 w-16 object-contain"
            onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextSibling.style.display = 'block'; }} />
          <Sparkles className="hidden h-10 w-10 text-sky-500" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Monitoring Kebersihan</h1>
        <p className="text-md text-slate-500">{NAMA_RS}</p>
      </div>

      <div className="space-y-3">
        <Kartu index={0} to="/input" ikon={ClipboardCheck} gradien="bg-gradient-to-br from-sky-500 to-blue-600"
          judul="Input Supervisi" deskripsi="Pilih area, isi ceklis, dan unggah foto" />
        <Kartu index={1} to="/dashboard" ikon={LayoutDashboard} gradien="bg-gradient-to-br from-emerald-500 to-teal-600"
          judul="Dashboard Monitoring" deskripsi="Skor, temuan, dan tindak lanjut" />
        <Kartu index={2} onClick={bukaLooker} ikon={BarChart3} gradien="bg-gradient-to-br from-violet-500 to-fuchsia-600"
          judul="Dashboard Looker"
          deskripsi={checker && !looker.isLoading && !url ? 'Belum diatur' : 'Laporan supervisi cleaning service (tab baru)'}
          aksi={<ExternalLink className="h-5 w-5 text-slate-400" />} />
      </div>

      <div className="mt-6"><PerluCekCs /></div>

      {checker && (
        <p className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-500">
          <UserRound className="h-4 w-4" /> Checker: <b className="text-slate-700">{checker.nama}</b>
          <button type="button" onClick={() => { setDariLooker(false); setGate(true); }}
            className="font-medium text-sky-600 hover:underline">Ganti</button>
        </p>
      )}

      <CheckerGate open={gate} judul="Pilih nama checker" onClose={() => setGate(false)}
        onSelesai={() => {
          setGate(false);
          if (dariLooker) { toast.success('Checker dipilih. Tekan kartu Looker sekali lagi.'); setDariLooker(false); }
        }} />
    </div>
  );
}