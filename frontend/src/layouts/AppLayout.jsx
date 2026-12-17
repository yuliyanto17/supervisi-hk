import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ClipboardCheck, Home, LayoutDashboard, LogOut, QrCode, Sparkles, User } from 'lucide-react';
import { clearAuth, useAuth } from '../lib/auth.js';

const NAMA_RS = import.meta.env.VITE_NAMA_RS || 'Rumah Sakit';

// Navigasi bawah (khusus HP). Disembunyikan di halaman form agar tidak menutupi tombol simpan.
const NAV = [
  { to: '/', label: 'Beranda', ikon: Home, end: true },
  { to: '/input', label: 'Supervisi', ikon: ClipboardCheck, end: false },
  { to: '/dashboard', label: 'Dashboard', ikon: LayoutDashboard },
];
const HALAMAN_NAV = ['/', '/input', '/dashboard'];

function NavBawah() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/70 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:hidden print:hidden">
      <div className="grid grid-cols-3">
        {NAV.map(({ to, label, ikon: Ikon, end }) => (
          <NavLink key={to} to={to} end={end}
                   className={({ isActive }) => 'flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition '
                     + (isActive ? 'text-brand-700' : 'text-slate-500 active:text-slate-800')}>
            {({ isActive }) => (
              <>
                <span className={'grid h-7 w-12 place-items-center rounded-full transition ' + (isActive ? 'bg-brand-100' : '')}>
                  <Ikon className="size-5" />
                </span>
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function Logo() {
  const [gagal, setGagal] = useState(false);
  if (gagal) {
    return (
      <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-md shadow-brand-600/30">
        <Sparkles className="size-5" />
      </span>
    );
  }
  return <img src="/logo.png" alt="Logo" onError={() => setGagal(true)} className="size-10 rounded-xl object-contain" />;
}

export default function AppLayout() {
  const auth = useAuth();
  const { pathname } = useLocation();
  const navBawah = HALAMAN_NAV.includes(pathname.replace(/\/+$/, '') || '/');

  return (
    <div className="relative min-h-dvh">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-100/80 to-transparent print:hidden" />

      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-3">
            <Logo />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-bold text-slate-800">Supervisi Kebersihan</span>
              <span className="block truncate text-xs text-slate-500">{NAMA_RS}</span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            {auth?.user.role === 'ADMIN' && (
              <Link to="/admin/qr" className="hidden h-9 items-center gap-1.5 rounded-full bg-brand-50 px-3 text-sm font-semibold text-brand-700 hover:bg-brand-100 sm:inline-flex">
                <QrCode className="size-4" /> Cetak QR
              </Link>
            )}
            {auth && (
              <div className="flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1">
                <User className="size-4 text-slate-500" />
                <span className="max-w-24 truncate text-sm font-medium text-slate-700">{auth.user.nama}</span>
                <button
                  type="button" onClick={clearAuth} title="Keluar / ganti checker" aria-label="Keluar"
                  className="grid size-8 place-items-center rounded-full text-slate-500 hover:bg-white hover:text-red-600"
                >
                  <LogOut className="size-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* hanya opacity (bukan transform) agar elemen fixed di dalamnya tidak bergeser */}
      <motion.main
        key={pathname}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}
        className={'relative mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8 print:max-w-none print:p-0' + (navBawah ? ' pb-24 sm:pb-8' : '')}
      >
        <Outlet />
      </motion.main>

      {navBawah && <NavBawah />}
    </div>
  );
}