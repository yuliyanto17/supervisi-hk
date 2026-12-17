import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Building2, ChevronRight, ClipboardCheck, Clock, Droplets, LayoutDashboard, MapPin, User } from 'lucide-react';
import { api } from '../lib/api.js';
import { useKategori } from '../lib/queries.js';
import { kategoriDari } from '../lib/skor.js';
import { formatJam, formatWaktu } from '../lib/format.js';
import { Badge, Card, ErrorState, FadeUp, Notice, Skeleton, cn, tone } from '../components/ui.jsx';

function Tile({ to, icon: Icon, judul, deskripsi, utama }) {
  return (
    <motion.div whileTap={{ scale: 0.97 }} whileHover={{ y: -2 }}>
      <Link
        to={to}
        className={cn(
          'flex items-center gap-4 rounded-2xl p-5 transition',
          utama
            ? 'bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-xl shadow-brand-600/25'
            : 'bg-white text-slate-800 shadow-sm ring-1 ring-slate-200'
        )}
      >
        <span className={cn('grid size-14 shrink-0 place-items-center rounded-2xl', utama ? 'bg-white/20' : 'bg-brand-50 text-brand-600')}>
          <Icon className="size-7" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold">{judul}</span>
          <span className={cn('block text-sm', utama ? 'text-brand-100' : 'text-slate-500')}>{deskripsi}</span>
        </span>
        <ChevronRight className={cn('size-5 shrink-0', utama ? 'text-white/70' : 'text-slate-400')} />
      </Link>
    </motion.div>
  );
}

export default function ScanPage() {
  const { token } = useParams();
  const kategori = useKategori();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['scan', token],
    queryFn: () => api.get(`/scan/${token}`),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-28" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }
  if (error) {
    const tidakDikenal = error.status === 400 || error.status === 404;
    return (
      <ErrorState
        message={tidakDikenal ? 'QR tidak dikenali atau area sudah nonaktif' : error.message}
        onRetry={tidakDikenal ? undefined : refetch}
      />
    );
  }

  const { area, terakhir, sudah_dicek_shift_ini, shift_default } = data;
  const IconArea = area.tipe.kode === 'TOILET' ? Droplets : Building2;
  const kat = terakhir ? kategoriDari(terakhir.total_skor, kategori.data) : null;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <FadeUp>
        <div className="rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-6 text-white shadow-xl shadow-brand-700/20">
          <div className="flex items-start gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20 backdrop-blur">
              <IconArea className="size-7" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wider text-brand-100">
                {area.kode_area} · {area.tipe.nama}
              </p>
              <h1 className="mt-1 text-2xl font-bold leading-tight">{area.nama_area}</h1>
              {(area.gedung || area.lantai) && (
                <p className="mt-1.5 flex items-center gap-1 text-sm text-brand-100">
                  <MapPin className="size-4" />
                  {[area.gedung, area.lantai && `Lantai ${area.lantai}`].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>
        </div>
      </FadeUp>

      {sudah_dicek_shift_ini && (
        <FadeUp delay={0.05}>
          <Notice>
            Area ini sudah disupervisi pada shift <b>{shift_default.nama}</b> pukul{' '}
            <b>{formatJam(sudah_dicek_shift_ini)}</b>. Anda tetap dapat menginput lagi.
          </Notice>
        </FadeUp>
      )}

      <FadeUp delay={0.1}>
        <Card className="p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Supervisi terakhir</p>
          {terakhir ? (
            <div className="flex items-center gap-4">
              <div className="text-center">
                <div className={cn('text-4xl font-extrabold tabular-nums', tone(kat?.warna).text)}>
                  {Math.round(terakhir.total_skor)}
                </div>
                {kat && <Badge warna={kat.warna}>{kat.nama}</Badge>}
              </div>
              <div className="min-w-0 flex-1 space-y-1 border-l border-slate-100 pl-4 text-sm text-slate-600">
                <p className="flex items-center gap-1.5"><Clock className="size-4 text-slate-400" />{formatWaktu(terakhir.waktu_supervisi)} · {terakhir.shift}</p>
                <p className="flex items-center gap-1.5"><User className="size-4 text-slate-400" />Petugas: {terakhir.petugas}</p>
                {terakhir.jumlah_temuan > 0 && <p className="font-medium text-amber-600">{terakhir.jumlah_temuan} temuan</p>}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Area ini belum pernah disupervisi.</p>
          )}
        </Card>
      </FadeUp>

      <FadeUp delay={0.15} className="space-y-3">
        <Tile utama to={`/scan/${token}/input`} icon={ClipboardCheck} judul="Input Supervisi" deskripsi="Isi ceklis penilaian kebersihan" />
        <Tile to={`/dashboard?area_id=${area.id}`} icon={LayoutDashboard} judul="Dashboard Monitoring" deskripsi="Lihat riwayat dan tindak lanjut" />
      </FadeUp>
    </div>
  );
}