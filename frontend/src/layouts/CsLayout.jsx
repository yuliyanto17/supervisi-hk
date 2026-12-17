import { Link, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CS_BASE } from '../lib/kebersihan.js';
import { Logo } from './AppLayout.jsx';

const NAMA_RS = import.meta.env.VITE_NAMA_RS || 'Rumah Sakit';

// Layout portal petugas cleaning service: tanpa menu supervisi, dashboard, maupun login checker
export default function CsLayout() {
  const { pathname } = useLocation();
  return (
    <div className="relative min-h-dvh">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-100/80 to-transparent" />

      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link to={CS_BASE} className="flex min-w-0 items-center gap-3">
            <Logo />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-bold text-slate-800">Input Kebersihan CS</span>
              <span className="block truncate text-xs text-slate-500">{NAMA_RS}</span>
            </span>
          </Link>
        </div>
      </header>

      <motion.main
        key={pathname}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}
        className="relative mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8"
      >
        <Outlet />
      </motion.main>
    </div>
  );
}
