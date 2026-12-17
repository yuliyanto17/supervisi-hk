import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, ChevronRight, Clock, ClipboardCheck, MapPin, Send, User } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import {
  useAreaList, useAreaTersupervisi, useIndikator, useKategori, useKebersihanDetail, usePetugas, useShift, useTipeArea,
} from '../lib/queries.js';
import { labelJenis, menuDariKode } from '../lib/kebersihan.js';
import { daftarJenis } from '../lib/jenisSupervisi.js';
import { NA, hitungSkor, kategoriDari } from '../lib/skor.js';
import { formatJam, formatTanggal } from '../lib/format.js';
import {
  Badge, Button, Card, ErrorState, FadeUp, Field, Notice, Segmented, Select, Skeleton, Textarea, btn, tone, cn,
} from '../components/ui.jsx';
import CheckerGate from '../components/CheckerGate.jsx';
import AreaPicker from '../components/AreaPicker.jsx';
import TombolBeranda from '../components/TombolBeranda.jsx';
import FotoPicker from '../components/FotoPicker.jsx';
import IndikatorCard from '../components/IndikatorCard.jsx';
import SkorRing from '../components/SkorRing.jsx';
import Lightbox, { FotoGrid } from '../components/Lightbox.jsx';
import TambahArea from '../components/TambahArea.jsx';

const keBagian = (id) =>
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });

/* ============ HALAMAN ============ */
// Tiga jalur masuk:
//   /input              -> kartu jenis supervisi (Bangsal, Toilet, Selasar, Penunjang)
//   /input/:jenis       -> pilih area jenis tersebut, lalu isi ceklis
//   /scan/:token/input  -> dari QR per area (stiker lama)
//   /input/cek/:id      -> cross-check pekerjaan petugas CS (dari beranda)
export default function InputPage() {
  const { token, jenis, kebersihanId } = useParams();
  if (kebersihanId) return <InputDariCs key={kebersihanId} id={kebersihanId} />;
  if (token) return <InputDariQr key={token} token={token} />;
  if (jenis) return <InputPerJenis key={jenis} slug={jenis} />;
  return <PilihJenis />;
}

function Gate({ backTo, batalLabel }) {
  const auth = useAuth();
  return (
    <AnimatePresence>
      {!auth && <CheckerGate key="gate" backTo={backTo} batalLabel={batalLabel} />}
    </AnimatePresence>
  );
}

function IsiScan({ scan, ...props }) {
  const auth = useAuth();
  if (scan.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-64" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (scan.error) return <ErrorState message={scan.error.message} onRetry={scan.refetch} />;
  if (!scan.data) return null;
  return <InputForm scan={scan.data} auth={auth} {...props} />;
}

function InputDariQr({ token }) {
  const scan = useQuery({ queryKey: ['scan', token], queryFn: () => api.get(`/scan/${token}`) });
  const backTo = `/scan/${token}`;
  return (
    <>
      <IsiScan scan={scan} backTo={backTo} dariQr onAreaLain={null} />
      <Gate backTo={backTo} batalLabel="Batal, kembali ke halaman area" />
    </>
  );
}

/* ---------- cross-check pekerjaan CS ---------- */
function InputDariCs({ id }) {
  const cs = useKebersihanDetail(id);
  const areaId = cs.data?.area_cek_id;
  const scan = useQuery({
    queryKey: ['scan', 'area', areaId],
    queryFn: () => api.get(`/scan/area/${areaId}`),
    enabled: !!areaId && !cs.data?.supervisi_cek_id,
  });

  const kembali = (
    <Link to="/" className="mb-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-95">
      <ArrowLeft className="size-4" /> Beranda
    </Link>
  );
  let isi;
  if (cs.isLoading) isi = <Skeleton className="h-64" />;
  else if (cs.error) isi = <ErrorState message={cs.error.message} onRetry={cs.error.status === 404 ? undefined : cs.refetch} />;
  else if (cs.data.supervisi_cek_id) isi = <Notice tone="hijau">Pekerjaan CS ini sudah dicek supervisi. Pilih pekerjaan lain di beranda.</Notice>;
  else if (cs.data.status !== 'SELESAI') isi = <Notice>Pekerjaan CS ini belum selesai (foto sesudah belum diunggah).</Notice>;
  else if (!areaId) isi = <Notice>Lokasi pekerjaan ini belum terdaftar sebagai area supervisi.</Notice>;
  else isi = <IsiScan scan={scan} backTo="/" dariQr={false} cs={cs.data} onAreaLain={null} />;

  return (
    <>
      {kembali}
      <h1 className="mb-4 flex items-center gap-2 text-2xl font-bold text-slate-800">
        <ClipboardCheck className="size-6 text-brand-600" /> Cek Hasil Kerja CS
      </h1>
      {isi}
      <Gate backTo="/" batalLabel="Batal, kembali ke beranda" />
    </>
  );
}

/* ---------- langkah 1: kartu jenis supervisi ---------- */
function PilihJenis() {
  const tipe = useTipeArea();
  const area = useAreaList();
  const shifts = useShift();
  const shiftSekarang = shifts.data?.find((s) => s.is_default)?.id;
  const sudah = useAreaTersupervisi(shiftSekarang);
  const sudahSet = useMemo(() => new Set((sudah.data ?? []).map((x) => x.area_id)), [sudah.data]);
  const jenis = daftarJenis(tipe.data);

  return (
    <>
      <div className="mb-4"><TombolBeranda /></div>
      <h1 className="text-2xl font-bold text-slate-800">Input Supervisi</h1>
      <p className="mb-5 text-sm text-slate-500">Pilih jenis supervisi yang akan dilakukan</p>

      {tipe.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : tipe.error ? (
        <ErrorState message={tipe.error.message} onRetry={tipe.refetch} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {jenis.map((j, i) => {
            const daftar = (area.data ?? []).filter((a) => a.tipe_area_id === j.id);
            const dicek = daftar.filter((a) => sudahSet.has(a.id)).length;
            const Ikon = j.ikon;
            return (
              <FadeUp key={j.id} delay={i * 0.05}>
                <Link to={`/input/${j.slug}`}
                      className="flex h-full items-center gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md active:scale-[.98]">
                  <span className={cn('grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg', j.gradien)}>
                    <Ikon className="size-7" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold leading-tight text-slate-900">{j.judul}</span>
                    {j.deskripsi && <span className="block text-sm text-slate-500">{j.deskripsi}</span>}
                    {area.data && (
                      <span className="mt-1 block text-xs text-slate-500">
                        {daftar.length} area{shiftSekarang && daftar.length > 0 && <> · <b className={dicek ? 'text-emerald-600' : ''}>{dicek} dicek</b> shift ini</>}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-slate-400" />
                </Link>
              </FadeUp>
            );
          })}
        </div>
      )}
      <Gate backTo="/" batalLabel="Batal, kembali ke beranda" />
    </>
  );
}

/* ---------- langkah 2: pilih area jenis tsb + isi ceklis ---------- */
function InputPerJenis({ slug }) {
  const tipe = useTipeArea();
  const [areaId, setAreaId] = useState(null);
  const shifts = useShift();
  const shiftSekarang = shifts.data?.find((s) => s.is_default)?.id;
  const jenis = daftarJenis(tipe.data).find((j) => j.slug === slug);
  const [tambah, setTambah] = useState(null);   // null = tertutup, string = nama awal
  const bolehTambah = jenis && jenis.kode !== 'BANGSAL';   // bangsal diambil dari SIMRS

  const scan = useQuery({
    queryKey: ['scan', 'area', areaId],
    queryFn: () => api.get(`/scan/area/${areaId}`),
    enabled: !!areaId,
  });

  if (tipe.data && !jenis) return <Navigate to="/input" replace />;
  const Ikon = jenis?.ikon;

  return (
    <>
      <Link to="/input" className="mb-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-95">
        <ArrowLeft className="size-4" /> Jenis supervisi
      </Link>
      <div className="mb-4 flex items-center gap-3">
        {Ikon && (
          <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md', jenis.gradien)}>
            <Ikon className="size-6" />
          </span>
        )}
        <h1 className="text-2xl font-bold text-slate-800">{jenis?.judul ?? 'Input Supervisi'}</h1>
      </div>
      <div className="mb-4">
        <AreaPicker value={areaId} onChange={(a) => setAreaId(a.id)} shiftId={shiftSekarang}
                    tipeId={jenis?.id} defaultBuka={!areaId}
                    onTambah={bolehTambah ? (nama) => setTambah(nama) : null} />
      </div>
      {bolehTambah && (
        <TambahArea open={tambah !== null} namaAwal={tambah ?? ''} onClose={() => setTambah(null)} tipe={jenis}
                    onDibuat={(a) => { setTambah(null); setAreaId(a.id); }} />
      )}
      {!areaId && (
        <Card className="p-8 text-center text-sm text-slate-500">Pilih area terlebih dahulu untuk mulai mengisi ceklis.</Card>
      )}
      {areaId && (
        <IsiScan key={areaId} scan={scan} backTo="/input" dariQr={false}
                 onAreaLain={() => { setAreaId(null); window.scrollTo({ top: 0 }); }} />
      )}
      <Gate backTo="/input" batalLabel="Batal, kembali" />
    </>
  );
}

/* ============ FORM ============ */
function InputForm({ scan, auth, backTo, dariQr, onAreaLain, cs }) {
  const { area, template, shift_default, sudah_dicek_shift_ini } = scan;
  const manual = template.pilih_manual;
  const qc = useQueryClient();

  const [templateId, setTemplateId] = useState(manual ? null : template.pilihan[0].id);
  const [petugasId, setPetugasId] = useState(cs ? String(cs.petugas_id) : '');
  const [lihat, setLihat] = useState(null);
  const [shiftId, setShiftId] = useState(shift_default.id);
  const [jawaban, setJawaban] = useState({});
  const [catatanInd, setCatatanInd] = useState({});
  const [catatan, setCatatan] = useState('');
  const [fotos, setFotos] = useState([]);
  const [dicoba, setDicoba] = useState(false);
  const [hasil, setHasil] = useState(null);

  const petugas = usePetugas();
  const shifts = useShift();
  const kategori = useKategori();
  const indikator = useIndikator(templateId);
  const daftar = useMemo(() => indikator.data ?? [], [indikator.data]);
  const ringkas = useMemo(() => hitungSkor(daftar, jawaban), [daftar, jawaban]);
  const kat = kategoriDari(ringkas.skor, kategori.data);

  // bersihkan URL preview saat halaman ditutup
  const fotosRef = useRef(fotos);
  fotosRef.current = fotos;
  useEffect(() => () => fotosRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  const pilihTemplate = (id) => {
    setTemplateId(id);
    setJawaban({});
    setCatatanInd({});
  };
  const tambahFoto = (items) => setFotos((p) => [...p, ...items].slice(0, 5));
  const hapusFoto = (id) =>
    setFotos((p) => {
      const f = p.find((x) => x.id === id);
      if (f) URL.revokeObjectURL(f.url);
      return p.filter((x) => x.id !== id);
    });

  const simpan = useMutation({
    mutationFn: (fd) => api.post('/supervisi', fd),
    onSuccess: (res) => {
      setHasil(res);
      qc.invalidateQueries({ queryKey: ['scan'] });
      qc.invalidateQueries({ queryKey: ['ref', 'area-tersupervisi'] });
      qc.invalidateQueries({ queryKey: ['supervisi'] });
      qc.invalidateQueries({ queryKey: ['tl'] });
      qc.invalidateQueries({ queryKey: ['progres'] });
      qc.invalidateQueries({ queryKey: ['kebersihan'] });
      window.scrollTo({ top: 0 });
    },
    onError: (e) => toast.error(e.message),
  });

  function kirim() {
    setDicoba(true);
    if (!templateId) { toast.error('Pilih jenis ceklis terlebih dahulu'); return keBagian('sec-info'); }
    if (!petugasId) { toast.error('Pilih petugas yang dinilai'); return keBagian('sec-info'); }
    const belum = daftar.find((i) => jawaban[i.id] === undefined);
    if (belum) { toast.error(`Indikator "${belum.nama}" belum dinilai`); return keBagian(`ind-${belum.id}`); }
    if (!fotos.length) { toast.error('Foto bukti wajib diambil minimal 1'); return keBagian('sec-foto'); }

    const payload = {
      area_id: area.id,
      ...(manual && { template_id: templateId }),
      ...(cs && { kebersihan_id: cs.id }),
      petugas_id: Number(petugasId),
      shift_id: shiftId,
      catatan: catatan.trim() || null,
      detail: daftar.map((i) => {
        const j = jawaban[i.id];
        const opsi = i.opsi.find((o) => o.id === j);
        return {
          indikator_id: i.id,
          opsi_id: j === NA ? null : j,
          catatan: opsi?.is_temuan ? catatanInd[i.id]?.trim() || null : null,
        };
      }),
    };

    const fd = new FormData();
    fd.append('payload', JSON.stringify(payload));
    fotos.forEach((f, n) => fd.append('foto', f.file, `foto-${n + 1}.jpg`));
    simpan.mutate(fd);
  }

  if (hasil) return <Sukses hasil={hasil} area={area} backTo={backTo} dariQr={dariQr} onAreaLain={onAreaLain} cs={cs} />;

  const persen = ringkas.total ? (ringkas.terjawab / ringkas.total) * 100 : 0;

  return (
    <div className="pb-32">
      {dariQr && (
        <>
          <Link to={backTo} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
            <ArrowLeft className="size-4" /> Kembali ke area
          </Link>
          <h1 className="mb-4 text-2xl font-bold text-slate-800">Input Supervisi</h1>
        </>
      )}

      <div className="grid gap-4 lg:grid-cols-5 lg:items-start">
        {/* ---------- INFO ---------- */}
        <FadeUp className="lg:col-span-2 lg:col-start-1">
          <Card id="sec-info" className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><MapPin className="size-5" /></span>
              <div className="min-w-0">
                <p className="text-xs text-slate-500">{area.kode_area} · {area.tipe.nama}</p>
                <p className="truncate font-semibold text-slate-800">{area.nama_area}</p>
              </div>
            </div>

            {sudah_dicek_shift_ini && <Notice>Area ini sudah dicek pada shift saat ini. Tetap boleh menginput lagi.</Notice>}

            {manual && (
              <Field label="Jenis ceklis" required hint="Area penunjang: pilih ceklis sesuai ruangan yang dinilai"
                     error={dicoba && !templateId ? 'Pilih jenis ceklis' : null}>
                <Segmented
                  options={template.pilihan.map((t) => ({ value: t.id, label: t.nama }))}
                  value={templateId} onChange={pilihTemplate}
                />
              </Field>
            )}

            <Field label="Petugas cleaning service" required error={dicoba && !petugasId ? 'Pilih petugas' : null}
                   hint={petugas.data?.length === 0 ? 'Belum ada data petugas. Import ke tabel petugas.' : null}>
              <Select value={petugasId} onChange={(e) => setPetugasId(e.target.value)} disabled={petugas.isLoading}>
                <option value="">{petugas.isLoading ? 'Memuat…' : '— Pilih petugas —'}</option>
                {petugas.data?.map((p) => (
                  <option key={p.id} value={p.id}>{p.nama}{p.vendor ? ` (${p.vendor})` : ''}</option>
                ))}
              </Select>
            </Field>

            <Field label="Shift">
              <Segmented
                options={(shifts.data ?? []).map((s) => ({ value: s.id, label: s.nama, sub: `${s.jam_mulai}–${s.jam_selesai}` }))}
                value={shiftId} onChange={setShiftId}
              />
            </Field>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-sm text-slate-500">
              <span className="flex items-center gap-1.5"><User className="size-4" />Checker: <b className="text-slate-700">{auth?.user.nama ?? '–'}</b></span>
              <span className="flex items-center gap-1.5"><Clock className="size-4" />{formatTanggal(new Date())}</span>
            </div>
          </Card>
        </FadeUp>

        {cs && (
          <FadeUp className="lg:col-span-2 lg:col-start-1" delay={0.05}>
            <HasilKerjaCs cs={cs} onLihat={setLihat} />
          </FadeUp>
        )}

        {/* ---------- INDIKATOR (kolom kanan di layar lebar) ---------- */}
        <section className="space-y-3 lg:col-span-3 lg:col-start-3 lg:row-span-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-bold text-slate-800">Penilaian</h2>
            {daftar.length > 0 && <span className="text-sm font-medium text-slate-500">{ringkas.terjawab}/{ringkas.total} dinilai</span>}
          </div>

          {!templateId && <Card className="p-8 text-center text-sm text-slate-500">Pilih jenis ceklis untuk menampilkan indikator.</Card>}
          {indikator.isLoading && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
          {indikator.error && <ErrorState message={indikator.error.message} onRetry={indikator.refetch} />}

          {daftar.map((ind, idx) => (
            <FadeUp key={ind.id} delay={Math.min(idx * 0.04, 0.3)}>
              <IndikatorCard
                indikator={ind} nomor={idx + 1} value={jawaban[ind.id]} catatan={catatanInd[ind.id]}
                error={dicoba}
                onChange={(v) => setJawaban((p) => ({ ...p, [ind.id]: v }))}
                onCatatan={(v) => setCatatanInd((p) => ({ ...p, [ind.id]: v }))}
              />
            </FadeUp>
          ))}
        </section>

        {/* ---------- FOTO ---------- */}
        <FadeUp className="lg:col-span-2 lg:col-start-1" delay={0.1}>
          <Card id="sec-foto" className="p-4 sm:p-5">
            <h2 className="mb-3 font-bold text-slate-800">Foto bukti <span className="text-red-500">*</span></h2>
            <FotoPicker fotos={fotos} onAdd={tambahFoto} onRemove={hapusFoto}
                        error={dicoba && !fotos.length ? 'Foto wajib diambil minimal 1' : null} />
          </Card>
        </FadeUp>

        {/* ---------- CATATAN ---------- */}
        <FadeUp className="lg:col-span-2 lg:col-start-1" delay={0.15}>
          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 font-bold text-slate-800">Catatan <span className="text-sm font-normal text-slate-400">(opsional)</span></h2>
            <Textarea rows={3} maxLength={500} value={catatan} onChange={(e) => setCatatan(e.target.value)}
                      placeholder="Catatan umum untuk supervisi ini" />
            <p className="mt-1 text-right text-xs text-slate-400">{catatan.length}/500</p>
          </Card>
        </FadeUp>
      </div>

      <Lightbox src={lihat} onClose={() => setLihat(null)} />

      {/* ---------- BAR SIMPAN ---------- */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className={cn('text-2xl font-extrabold tabular-nums', tone(kat?.warna).text)}>
                {ringkas.skor == null ? '–' : Math.round(ringkas.skor)}
              </span>
              <span className="truncate text-sm text-slate-500">
                {kat ? kat.nama : 'Skor sementara'}
                {ringkas.temuan > 0 && <span className="font-medium text-amber-600"> · {ringkas.temuan} temuan</span>}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <motion.div className="h-full rounded-full bg-brand-500" animate={{ width: `${persen}%` }} transition={{ duration: 0.3 }} />
            </div>
          </div>
          <Button size="lg" icon={Send} onClick={kirim} loading={simpan.isPending} className="shrink-0">Simpan</Button>
        </div>
      </div>
    </div>
  );
}

/* ============ SUKSES ============ */
function Sukses({ hasil, area, backTo, dariQr, onAreaLain, cs }) {
  const warna = hasil.kategori?.warna;
  return (
    <div className="mx-auto max-w-md space-y-3">
      <Card className="p-8 text-center">
        <motion.div
          initial={{ scale: 0 }} animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14 }}
          className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/40"
        >
          <Check className="size-9" strokeWidth={3} />
        </motion.div>
        <h1 className="mt-4 text-2xl font-bold text-slate-800">Supervisi tersimpan</h1>
        <p className="mt-1 text-slate-500">{area.nama_area}</p>

        <div className="my-6"><SkorRing value={hasil.total_skor} warna={warna} /></div>
        {hasil.kategori && <Badge warna={warna} className="px-4 py-1 text-sm">{hasil.kategori.nama}</Badge>}

        <div className="mt-5">
          {hasil.jumlah_temuan > 0 ? (
            <Notice><b>{hasil.jumlah_temuan} temuan</b> masuk ke daftar tindak lanjut (status OPEN).</Notice>
          ) : (
            <Notice tone="hijau">Tidak ada temuan. Kerja bagus!</Notice>
          )}
        </div>
      </Card>

      {cs ? (
        <Link to="/" className={btn('primary', 'lg', 'w-full')}>Cek pekerjaan CS lainnya</Link>
      ) : dariQr ? (
        <Link to={backTo} className={btn('primary', 'lg', 'w-full')}>Kembali ke halaman area</Link>
      ) : (
        <button type="button" onClick={onAreaLain} className={btn('primary', 'lg', 'w-full')}>Input area lain</button>
      )}
      <Link to={`/dashboard?area_id=${area.id}`} className={btn('secondary', 'lg', 'w-full')}>Lihat dashboard area ini</Link>
      {!dariQr && !cs && <Link to="/input" className={btn('secondary', 'lg', 'w-full')}>Pilih jenis supervisi lain</Link>}
    </div>
  );
}

/* ============ HASIL KERJA CS (cross-check) ============ */
function HasilKerjaCs({ cs, onLihat }) {
  const m = menuDariKode(cs.menu);
  const jenis = labelJenis(cs.jenis_pembersihan);
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div>
        <h2 className="font-bold text-slate-800">Hasil kerja petugas CS</h2>
        <p className="text-sm text-slate-500">
          {m?.judul}{jenis && ` · ${jenis}`}{cs.nama_ruang && ` · ${cs.nama_ruang}`}
        </p>
        <p className="text-sm text-slate-500">
          {cs.petugas} · {formatJam(cs.waktu_mulai)}–{formatJam(cs.waktu_selesai)}
        </p>
      </div>
      {cs.catatan && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{cs.catatan}</p>}
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Sebelum</p>
        <FotoGrid urls={cs.foto_sebelum.map((f) => f.url)} onOpen={onLihat} />
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Sesudah</p>
        <FotoGrid urls={cs.foto_sesudah.map((f) => f.url)} onOpen={onLihat} />
      </div>
      <p className="text-xs text-slate-500">Bandingkan dengan kondisi area sekarang, lalu isi penilaian.</p>
    </Card>
  );
}
