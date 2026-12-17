import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer } from 'lucide-react';

const NAMA_RS = import.meta.env.VITE_NAMA_RS || 'Rumah Sakit';
const KUNCI = 'supervisi_qr_alamat';

export default function AdminQrPage() {
  const [alamat, setAlamat] = useState(() => localStorage.getItem(KUNCI) || `${window.location.origin}/`);
  const [jumlah, setJumlah] = useState(6);

  const ubahAlamat = (v) => { setAlamat(v); localStorage.setItem(KUNCI, v); };
  const n = Math.min(48, Math.max(1, Number(jumlah) || 1));

  return (
    <div className="mx-auto max-w-4xl p-4">
      <style>{`@page{size:A4;margin:10mm} @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`}</style>

      <div className="mb-6 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
        <h1 className="text-lg font-bold">Cetak QR Supervisi</h1>
        <label className="block text-sm">
          <span className="text-slate-600">Alamat tujuan QR (gunakan nama DNS RS, bukan IP)</span>
          <input value={alamat} onChange={(e) => ubahAlamat(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-sky-400" />
        </label>
        <label className="block text-sm">
          <span className="text-slate-600">Jumlah QR (1–48)</span>
          <input type="number" min={1} max={48} value={jumlah} onChange={(e) => setJumlah(e.target.value)}
            className="mt-1 w-28 rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-sky-400" />
        </label>
        <button type="button" onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 font-medium text-white shadow hover:bg-sky-700 active:scale-95">
          <Printer className="h-4 w-4" /> Cetak
        </button>
        <p className="text-xs text-slate-500">Pada dialog cetak, aktifkan "Background graphics".</p>
      </div>

      <div className="grid grid-cols-2 gap-4 print:gap-3">
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="flex break-inside-avoid flex-col items-center rounded-2xl border-2 border-slate-300 p-5 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{NAMA_RS}</p>
            <p className="mb-3 text-lg font-bold text-slate-900">Supervisi Kebersihan</p>
            <QRCodeSVG value={alamat} size={190} level="M" />
            <p className="mt-3 text-sm font-medium text-slate-700">Scan untuk Input & Dashboard</p>
          </div>
        ))}
      </div>
    </div>
  );
}