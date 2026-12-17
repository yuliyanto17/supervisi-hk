import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { useAreaList, useBangsal, usePetugas } from '../lib/queries.js';
import { CS_BASE, JENIS_PEMBERSIHAN, menuDariSlug, petugasTersimpan, simpanPetugas } from '../lib/kebersihan.js';
import { Button, Card, Field, Segmented, Select, Textarea, cn } from '../components/ui.jsx';
import FotoPicker from '../components/FotoPicker.jsx';
import TombolMenuCs from '../components/TombolMenuCs.jsx';
import CsProjectForm from './CsProjectForm.jsx';

const SUMBER_SAMPAH = [
  { value: 'RAWAT_INAP', label: 'Rawat Inap', sub: 'Pilih bangsal' },
  { value: 'PENUNJANG', label: 'Penunjang', sub: 'Pilih area' },
];

export default function CsInputPage() {
  const { menu: slug } = useParams();
  const menu = menuDariSlug(slug);
  if (!menu) return <Navigate to={CS_BASE} replace />;
  if (menu.lokasi === 'TEKS') return <CsProjectForm menu={menu} />;
  return <Form key={menu.kode} menu={menu} />;
}

function Form({ menu }) {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [sumber, setSumber] = useState('');          // khusus SAMPAH
  const [kodeBangsal, setKodeBangsal] = useState('');
  const [kodeRuang, setKodeRuang] = useState('');
  const [areaId, setAreaId] = useState('');
  const [jenis, setJenis] = useState('');
  const [petugasId, setPetugasId] = useState(petugasTersimpan);
  const [fotos, setFotos] = useState([]);
  const [catatan, setCatatan] = useState('');
  const [dicoba, setDicoba] = useState(false);

  // lokasi yang dipakai menu ini
  const pakaiBangsal = menu.lokasi === 'RUANG' || (menu.lokasi === 'SAMPAH' && sumber === 'RAWAT_INAP');
  const pakaiRuang = menu.lokasi === 'RUANG';
  const tipeArea = menu.lokasi === 'AREA' ? menu.tipe : menu.lokasi === 'SAMPAH' && sumber === 'PENUNJANG' ? 3 : null;

  const bangsal = useBangsal(pakaiBangsal);
  const areaList = useAreaList();
  const petugas = usePetugas();

  const daftarArea = useMemo(
    () => (areaList.data ?? []).filter((a) => a.tipe_area_id === tipeArea),
    [areaList.data, tipeArea]);
  const daftarRuang = bangsal.data?.find((b) => b.kode_bangsal === kodeBangsal)?.ruang ?? [];

  // petugas tersimpan sudah tidak aktif -> kosongkan
  useEffect(() => {
    if (petugas.data && petugasId && !petugas.data.some((p) => String(p.id) === String(petugasId))) setPetugasId('');
  }, [petugas.data, petugasId]);

  const fotosRef = useRef(fotos);
  fotosRef.current = fotos;
  useEffect(() => () => fotosRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  const tambahFoto = (items) => setFotos((p) => [...p, ...items].slice(0, 5));
  const hapusFoto = (id) => setFotos((p) => {
    const f = p.find((x) => x.id === id);
    if (f) URL.revokeObjectURL(f.url);
    return p.filter((x) => x.id !== id);
  });

  const simpan = useMutation({
    mutationFn: (fd) => api.post('/kebersihan', fd),
    onSuccess: (res) => {
      simpanPetugas(petugasId);
      qc.invalidateQueries({ queryKey: ['kebersihan'] });
      toast.success('Foto sebelum tersimpan. Setelah selesai, unggah foto sesudah.');
      navigate(`${CS_BASE}/kerja/${res.id}`, { replace: true });
    },
    onError: (e) => toast.error(e.message),
  });

  // pesan error per field (tampil setelah tombol simpan ditekan)
  const err = {
    sumber: menu.lokasi === 'SAMPAH' && !sumber && 'Pilih ruangan: Rawat Inap atau Penunjang',
    bangsal: pakaiBangsal && !kodeBangsal && 'Pilih bangsal',
    ruang: pakaiRuang && !kodeRuang && 'Pilih ruangan',
    area: tipeArea && !areaId && 'Pilih area',
    jenis: menu.jenis && !jenis && 'Pilih jenis pembersihan',
    petugas: !petugasId && 'Pilih nama Anda',
    foto: !fotos.length && 'Foto sebelum wajib minimal 1',
  };
  const tampil = (k) => (dicoba ? err[k] || null : null);

  function kirim() {
    setDicoba(true);
    const pertama = Object.entries(err).find(([, v]) => v);
    if (pertama) {
      toast.error(pertama[1]);
      document.getElementById(`cs-${pertama[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const payload = {
      menu: menu.kode,
      sumber: menu.lokasi === 'SAMPAH' ? sumber : null,
      kode_bangsal: pakaiBangsal ? kodeBangsal : null,
      kode_ruang: pakaiRuang ? kodeRuang : null,
      area_id: tipeArea ? Number(areaId) : null,
      jenis_pembersihan: menu.jenis ? jenis : null,
      petugas_id: Number(petugasId),
      catatan: catatan.trim() || null,
    };
    const fd = new FormData();
    fd.append('payload', JSON.stringify(payload));
    fotos.forEach((f, n) => fd.append('foto', f.file, `sebelum-${n + 1}.jpg`));
    simpan.mutate(fd);
  }

  const Ikon = menu.ikon;
  const memuat = (q) => (q.isLoading ? 'Memuat…' : null);

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-8">
      <TombolMenuCs />
      <div className="flex items-center gap-3">
        <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md', menu.gradien)}>
          <Ikon className="size-6" />
        </span>
        <div>
          <h1 className="text-xl font-bold text-slate-800">{menu.judul}</h1>
          <p className="text-sm text-slate-500">Langkah 1 dari 2 · foto sebelum dibersihkan</p>
        </div>
      </div>

      {/* ---------- LOKASI ---------- */}
      <Card className="space-y-4 p-4 sm:p-5">
        <h2 className="font-bold text-slate-800">Lokasi</h2>

        {menu.lokasi === 'SAMPAH' && (
          <div id="cs-sumber">
            <Field label="Ruangan" required error={tampil('sumber')}>
              <Segmented options={SUMBER_SAMPAH} value={sumber}
                         onChange={(v) => { setSumber(v); setKodeBangsal(''); setAreaId(''); }} />
            </Field>
          </div>
        )}

        {pakaiBangsal && (
          <div id="cs-bangsal">
            <Field label="Bangsal" required error={tampil('bangsal') || bangsal.error?.message}>
              <Select value={kodeBangsal} disabled={bangsal.isLoading || !!bangsal.error}
                      onChange={(e) => { setKodeBangsal(e.target.value); setKodeRuang(''); }}>
                <option value="">{memuat(bangsal) || '— Pilih bangsal —'}</option>
                {bangsal.data?.map((b) => <option key={b.kode_bangsal} value={b.kode_bangsal}>{b.nama_bangsal}</option>)}
              </Select>
            </Field>
          </div>
        )}

        {pakaiRuang && (
          <div id="cs-ruang">
            <Field label="Ruangan" required error={tampil('ruang')}
                   hint={kodeBangsal && !daftarRuang.length ? 'Bangsal ini tidak memiliki data ruangan' : null}>
              <Select value={kodeRuang} disabled={!kodeBangsal} onChange={(e) => setKodeRuang(e.target.value)}>
                <option value="">{kodeBangsal ? '— Pilih ruangan —' : 'Pilih bangsal dahulu'}</option>
                {daftarRuang.map((r) => <option key={r.kode_ruang} value={r.kode_ruang}>{r.nama_ruang}</option>)}
              </Select>
            </Field>
          </div>
        )}

        {tipeArea && (
          <div id="cs-area">
            <Field label="Area" required error={tampil('area')}
                   hint={areaList.data && !daftarArea.length ? 'Belum ada area untuk tipe ini' : null}>
              <Select value={areaId} disabled={areaList.isLoading} onChange={(e) => setAreaId(e.target.value)}>
                <option value="">{memuat(areaList) || '— Pilih area —'}</option>
                {daftarArea.map((a) => <option key={a.id} value={a.id}>{a.nama_area}</option>)}
              </Select>
            </Field>
          </div>
        )}

        {menu.jenis && (
          <div id="cs-jenis">
            <Field label="Jenis pembersihan" required error={tampil('jenis')}>
              <Segmented options={JENIS_PEMBERSIHAN} value={jenis} onChange={setJenis} />
            </Field>
          </div>
        )}
      </Card>

      {/* ---------- PETUGAS ---------- */}
      <Card id="cs-petugas" className="p-4 sm:p-5">
        <Field label="Nama petugas CS" required error={tampil('petugas') || petugas.error?.message}
               hint="Pilih nama Anda sendiri. Akan diingat di HP ini.">
          <Select value={petugasId} disabled={petugas.isLoading} onChange={(e) => setPetugasId(e.target.value)}>
            <option value="">{memuat(petugas) || '— Pilih nama —'}</option>
            {petugas.data?.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
          </Select>
        </Field>
      </Card>

      {/* ---------- FOTO SEBELUM ---------- */}
      <Card id="cs-foto" className="p-4 sm:p-5">
        <h2 className="mb-3 flex items-center gap-2 font-bold text-slate-800">
          <Camera className="size-5 text-brand-600" /> Foto sebelum dibersihkan <span className="text-red-500">*</span>
        </h2>
        <FotoPicker fotos={fotos} onAdd={tambahFoto} onRemove={hapusFoto} error={tampil('foto')}
                    hint="Minimal 1, maksimal 5 foto kondisi sebelum dibersihkan" />
      </Card>

      {/* ---------- CATATAN ---------- */}
      <Card className="p-4 sm:p-5">
        <Field label="Catatan (opsional)">
          <Textarea rows={3} maxLength={500} value={catatan} onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Misal: lantai sangat kotor, tumpahan cairan" />
        </Field>
      </Card>

      <Button size="lg" className="w-full" onClick={kirim} loading={simpan.isPending}>
        Simpan &amp; mulai membersihkan
      </Button>
      <p className="text-center text-xs text-slate-500">Setelah selesai, Anda akan mengunggah foto sesudah dibersihkan.</p>
    </div>
  );
}
