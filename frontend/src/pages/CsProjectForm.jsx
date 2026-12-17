import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, Check, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { useCheckerList, usePetugas } from '../lib/queries.js';
import { CS_BASE, petugasTersimpan, simpanPetugas } from '../lib/kebersihan.js';
import { Button, Card, Field, Notice, Segmented, Select, Textarea, cn } from '../components/ui.jsx';
import FotoPicker from '../components/FotoPicker.jsx';
import TombolMenuCs from '../components/TombolMenuCs.jsx';

const STATUS = [
  { value: 'PROSES', label: 'On Progress', sub: 'Foto sesudah menyusul' },
  { value: 'SELESAI', label: 'Done', sub: 'Langsung foto sesudah' },
];
const inputCls = 'h-12 w-full rounded-xl bg-white px-4 text-base outline-none ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500';

/* ---------- daftar foto lokal (preview + bersih-bersih object URL) ---------- */
function useFotoLokal() {
  const [fotos, setFotos] = useState([]);
  const ref = useRef(fotos);
  ref.current = fotos;
  useEffect(() => () => ref.current.forEach((f) => URL.revokeObjectURL(f.url)), []);
  const tambah = (items) => setFotos((p) => [...p, ...items].slice(0, 5));
  const hapus = (id) => setFotos((p) => {
    const f = p.find((x) => x.id === id);
    if (f) URL.revokeObjectURL(f.url);
    return p.filter((x) => x.id !== id);
  });
  return [fotos, tambah, hapus];
}

/* ---------- pilih banyak petugas, dengan pencarian ---------- */
function PetugasMulti({ daftar, value, onChange, loading }) {
  const [cari, setCari] = useState('');
  const terpilih = value.map((id) => daftar.find((p) => p.id === id)).filter(Boolean);
  const hasil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return q ? daftar.filter((p) => p.nama.toLowerCase().includes(q)) : daftar;
  }, [daftar, cari]);
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <div className="space-y-2">
      {terpilih.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {terpilih.map((p, i) => (
            <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-brand-600 py-1 pl-3 pr-1 text-sm font-medium text-white">
              {p.nama}{i === 0 && <span className="text-xs opacity-75">(penginput)</span>}
              <button type="button" onClick={() => toggle(p.id)} aria-label={`Hapus ${p.nama}`}
                      className="grid size-6 place-items-center rounded-full hover:bg-white/20">
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
        <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder={loading ? 'Memuat…' : 'Cari nama petugas…'}
               className={cn(inputCls, 'pl-12')} />
      </div>
      <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl ring-1 ring-slate-200">
        {hasil.map((p) => {
          const aktif = value.includes(p.id);
          return (
            <li key={p.id}>
              <button type="button" onClick={() => toggle(p.id)}
                      className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition',
                        aktif ? 'bg-brand-50 font-semibold text-brand-800' : 'text-slate-700 hover:bg-slate-50')}>
                <span className={cn('grid size-5 shrink-0 place-items-center rounded-md ring-1',
                  aktif ? 'bg-brand-600 text-white ring-brand-600' : 'ring-slate-300')}>
                  {aktif && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                {p.nama}
              </button>
            </li>
          );
        })}
        {!loading && !hasil.length && <li className="px-4 py-3 text-sm text-slate-400">Tidak ditemukan</li>}
      </ul>
    </div>
  );
}

export default function CsProjectForm({ menu }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const petugas = usePetugas();
  const checker = useCheckerList();

  const [petugasIds, setPetugasIds] = useState(() => {
    const id = Number(petugasTersimpan());
    return id ? [id] : [];
  });
  const [checkerId, setCheckerId] = useState('');
  const [namaProject, setNamaProject] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [status, setStatus] = useState('');
  const [sebelum, tambahSebelum, hapusSebelum] = useFotoLokal();
  const [sesudah, tambahSesudah, hapusSesudah] = useFotoLokal();
  const [catatan, setCatatan] = useState('');
  const [dicoba, setDicoba] = useState(false);

  // buang petugas tersimpan yang sudah tidak aktif
  useEffect(() => {
    if (!petugas.data) return;
    const ada = new Set(petugas.data.map((p) => p.id));
    setPetugasIds((ids) => (ids.every((i) => ada.has(i)) ? ids : ids.filter((i) => ada.has(i))));
  }, [petugas.data]);

  const done = status === 'SELESAI';
  const err = {
    petugas: !petugasIds.length && 'Pilih minimal 1 petugas',
    checker: !checkerId && 'Pilih checker',
    nama: !namaProject.trim() && 'Isi nama project',
    lokasi: !lokasi.trim() && 'Isi lokasi project',
    sebelum: !sebelum.length && 'Foto sebelum wajib minimal 1',
    status: !status && 'Pilih status pengerjaan',
    sesudah: done && !sesudah.length && 'Status Done: foto sesudah wajib minimal 1',
  };
  const tampil = (k) => (dicoba ? err[k] || null : null);

  const simpan = useMutation({
    mutationFn: (fd) => api.post('/kebersihan', fd),
    onSuccess: (res) => {
      simpanPetugas(petugasIds[0]);
      qc.invalidateQueries({ queryKey: ['kebersihan'] });
      toast.success(res.status === 'SELESAI'
        ? 'Project tersimpan dengan status Done'
        : 'Project tersimpan (On Progress). Update ke Done setelah selesai.');
      navigate(`${CS_BASE}/kerja/${res.id}`, { replace: true });
    },
    onError: (e) => toast.error(e.message),
  });

  function kirim() {
    setDicoba(true);
    const pertama = Object.entries(err).find(([, v]) => v);
    if (pertama) {
      toast.error(pertama[1]);
      document.getElementById(`pj-${pertama[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const fd = new FormData();
    fd.append('payload', JSON.stringify({
      menu: menu.kode,
      petugas_ids: petugasIds,
      checker_id: Number(checkerId),
      nama_project: namaProject.trim(),
      lokasi_teks: lokasi.trim(),
      status,
      catatan: catatan.trim() || null,
    }));
    sebelum.forEach((f, n) => fd.append('foto', f.file, `sebelum-${n + 1}.jpg`));
    if (done) sesudah.forEach((f, n) => fd.append('foto_sesudah', f.file, `sesudah-${n + 1}.jpg`));
    simpan.mutate(fd);
  }

  const Ikon = menu.ikon;
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-8">
      <TombolMenuCs />
      <div className="flex items-center gap-3">
        <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md', menu.gradien)}>
          <Ikon className="size-6" />
        </span>
        <div>
          <h1 className="text-xl font-bold text-slate-800">{menu.judul}</h1>
          <p className="text-sm text-slate-500">Pekerjaan khusus dengan tim &amp; checker</p>
        </div>
      </div>

      {/* ---------- PETUGAS ---------- */}
      <Card id="pj-petugas" className="p-4 sm:p-5">
        <Field label="Petugas CS" required error={tampil('petugas') || petugas.error?.message}
               hint="Pilih nama Anda terlebih dahulu, lalu anggota tim lainnya">
          <PetugasMulti daftar={petugas.data ?? []} value={petugasIds} onChange={setPetugasIds} loading={petugas.isLoading} />
        </Field>
      </Card>

      {/* ---------- CHECKER ---------- */}
      <Card id="pj-checker" className="p-4 sm:p-5">
        <Field label="Checker" required error={tampil('checker') || checker.error?.message}>
          <Select value={checkerId} disabled={checker.isLoading} onChange={(e) => setCheckerId(e.target.value)}>
            <option value="">{checker.isLoading ? 'Memuat…' : '— Pilih checker —'}</option>
            {checker.data?.map((c) => <option key={c.id} value={c.id}>{c.nama_lengkap}</option>)}
          </Select>
        </Field>
      </Card>

      {/* ---------- PROJECT ---------- */}
      <Card className="space-y-4 p-4 sm:p-5">
        <h2 className="font-bold text-slate-800">Project</h2>
        <div id="pj-nama">
          <Field label="Nama project" required error={tampil('nama')}>
            <input value={namaProject} onChange={(e) => setNamaProject(e.target.value)} maxLength={150}
                   placeholder="Misal: Poles lantai, cuci karpet, bersih kaca gedung" className={inputCls} />
          </Field>
        </div>
        <div id="pj-lokasi">
          <Field label="Lokasi" required error={tampil('lokasi')}>
            <input value={lokasi} onChange={(e) => setLokasi(e.target.value)} maxLength={150}
                   placeholder="Misal: Lobby utama lantai 1" className={inputCls} />
          </Field>
        </div>
      </Card>

      {/* ---------- FOTO SEBELUM ---------- */}
      <Card id="pj-sebelum" className="p-4 sm:p-5">
        <h2 className="mb-3 flex items-center gap-2 font-bold text-slate-800">
          <Camera className="size-5 text-brand-600" /> Foto sebelum <span className="text-red-500">*</span>
        </h2>
        <FotoPicker fotos={sebelum} onAdd={tambahSebelum} onRemove={hapusSebelum} error={tampil('sebelum')}
                    hint="Minimal 1, maksimal 5 foto" />
      </Card>

      {/* ---------- STATUS ---------- */}
      <Card id="pj-status" className="p-4 sm:p-5">
        <Field label="Status pengerjaan" required error={tampil('status')}>
          <Segmented options={STATUS} value={status} onChange={setStatus} />
        </Field>
        {status === 'PROSES' && (
          <div className="mt-3">
            <Notice>Project masuk daftar <b>Belum selesai</b>. Setelah pekerjaan selesai, buka lagi lalu update ke <b>Done</b> dengan foto sesudah.</Notice>
          </div>
        )}
      </Card>

      {/* ---------- FOTO SESUDAH (hanya jika Done) ---------- */}
      {done && (
        <Card id="pj-sesudah" className="p-4 sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 font-bold text-slate-800">
            <Camera className="size-5 text-emerald-600" /> Foto sesudah <span className="text-red-500">*</span>
          </h2>
          <FotoPicker fotos={sesudah} onAdd={tambahSesudah} onRemove={hapusSesudah} error={tampil('sesudah')}
                      hint="Minimal 1, maksimal 5 foto" />
        </Card>
      )}

      {/* ---------- CATATAN ---------- */}
      <Card className="p-4 sm:p-5">
        <Field label="Catatan (opsional)">
          <Textarea rows={3} maxLength={500} value={catatan} onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Misal: butuh 2 hari, menunggu mesin poles" />
        </Field>
      </Card>

      <Button size="lg" className="w-full" onClick={kirim} loading={simpan.isPending}>
        {done ? 'Simpan project (Done)' : 'Simpan project'}
      </Button>
    </div>
  );
}
