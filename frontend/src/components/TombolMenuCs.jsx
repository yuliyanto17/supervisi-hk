import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { CS_BASE } from '../lib/kebersihan.js';

// Tombol kembali di portal petugas CS (pengganti TombolBeranda, tidak membuka menu supervisi)
export default function TombolMenuCs() {
  return (
    <Link to={CS_BASE} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-95">
      <ArrowLeft className="h-4 w-4" /> Menu CS
    </Link>
  );
}
