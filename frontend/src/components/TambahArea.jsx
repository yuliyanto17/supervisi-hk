import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import Drawer from './Drawer.jsx';
import { Button, Field } from './ui.jsx';

const inputCls = 'h-12 w-full rounded-xl bg-white px-4 text-base outline-none ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500';

/**
 * Checker menambah area baru (toilet umum, selasar, penunjang) langsung dari form supervisi.
 * Kode area dibuat otomatis oleh server. tipe = item dari daftarJenis().
 */
export default function TambahArea({ open, onClose, tipe, namaAwal = '', onDibuat }) {
  const qc = useQueryClient();
  const [nama, setNama] = useState('');
  const [gedung, setGedung] = useState('');
  const [lantai, setLantai] = useState('');
  const [dicoba, setDicoba] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNama(namaAwal);
    setGedung('');
    setLantai('');
    setDicoba(false);
  }, [open, namaAwal]);

  const simpan = useMutation({
    mutationFn: (body) => api.post('/ref/area', body),
    onSuccess: async (area) => {
      toast.success(`Area "${area.nama_area}" ditambahkan (${area.kode_area})`);
      await qc.invalidateQueries({ queryKey: ['ref', 'area'] });
      onDibuat?.(area);
    },
    onError: (e) => toast.error(e.message),
  });

  const salahNama = nama.trim().length < 3 ? 'Nama area minimal 3 huruf' : null;

  function kirim(e) {
    e.preventDefault();
    setDicoba(true);
    if (salahNama) return;
    simpan.mutate({
      tipe_area_id: tipe.id,
      nama_area: nama.trim(),
      gedung: gedung.trim() || null,
      lantai: lantai.trim() || null,
    });
  }

  return (
    <Drawer open={open} onClose={onClose} title={`Tambah area ${tipe?.nama ?? ''}`}>
      <form onSubmit={kirim} className="space-y-4 p-5">
        <p className="text-sm text-slate-500">
          Area baru langsung bisa dipakai untuk supervisi dan input petugas CS. Kode area dibuat otomatis.
        </p>
        <Field label="Nama area" required error={dicoba ? salahNama : null}
               hint="Contoh: KM Umum Kemoterapi, Selasar Poli Anak">
          <input autoFocus value={nama} onChange={(e) => setNama(e.target.value)} maxLength={100}
                 placeholder="Nama area" className={inputCls} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Gedung" hint="Opsional">
            <input value={gedung} onChange={(e) => setGedung(e.target.value)} maxLength={50} className={inputCls} />
          </Field>
          <Field label="Lantai" hint="Opsional">
            <input value={lantai} onChange={(e) => setLantai(e.target.value)} maxLength={20} className={inputCls} />
          </Field>
        </div>
        <div className="flex gap-2 pt-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>Batal</Button>
          <Button type="submit" icon={Plus} className="flex-1" loading={simpan.isPending}>Tambah area</Button>
        </div>
      </form>
    </Drawer>
  );
}
