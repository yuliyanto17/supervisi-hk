import { useRef, useState } from 'react';
import imageCompression from 'browser-image-compression';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Images, X } from 'lucide-react';
import { toast } from 'sonner';
import { Spinner, cn } from './ui.jsx';

export const MAX_FOTO = 5;
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function Tile({ icon: Icon, label, onClick, error }) {
  return (
    <button
      type="button" onClick={onClick}
      className={cn(
        'flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-sm font-medium transition active:scale-95',
        error ? 'border-red-300 bg-red-50 text-red-600' : 'border-brand-300 bg-brand-50 text-brand-700 hover:bg-brand-100'
      )}
    >
      <Icon className="size-6" />
      {label}
    </button>
  );
}

export default function FotoPicker({
  fotos, onAdd, onRemove, error, hint = 'Minimal 1 foto, dari kamera atau galeri',
}) {
  const kameraRef = useRef(null);
  const galeriRef = useRef(null);
  const [proses, setProses] = useState(0);
  const penuh = fotos.length + proses >= MAX_FOTO;

  async function onPilih(e) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const sisa = Math.max(MAX_FOTO - fotos.length - proses, 0);
    if (files.length > sisa) toast.info(`Maksimal ${MAX_FOTO} foto, sebagian tidak diambil`);
    const ambil = files.slice(0, sisa);
    if (!ambil.length) return;

    setProses((p) => p + ambil.length);
    const hasil = [];
    for (const f of ambil) {
      try {
        hasil.push(
          await imageCompression(f, {
            maxSizeMB: 0.8, maxWidthOrHeight: 1600, useWebWorker: true,
            fileType: 'image/jpeg', initialQuality: 0.8,
          })
        );
      } catch {
        hasil.push(f); // gagal kompres -> pakai file asli, backend tetap mengecilkan
      }
    }
    onAdd(hasil.map((file) => ({ id: newId(), file, url: URL.createObjectURL(file) })));
    setProses((p) => p - ambil.length);
  }

  return (
    <div>
      <input ref={kameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPilih} />
      <input ref={galeriRef} type="file" accept="image/*" multiple className="hidden" onChange={onPilih} />

      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-4">
        <AnimatePresence initial={false}>
          {fotos.map((f) => (
            <motion.div
              key={f.id} layout
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="relative aspect-square overflow-hidden rounded-xl ring-1 ring-slate-200"
            >
              <img src={f.url} alt="Foto bukti" className="size-full object-cover" />
              <button
                type="button" aria-label="Hapus foto" onClick={() => onRemove(f.id)}
                className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/60 text-white backdrop-blur active:scale-90"
              >
                <X className="size-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>

        {Array.from({ length: proses }).map((_, i) => (
          <div key={`p${i}`} className="grid aspect-square place-items-center rounded-xl bg-slate-100 text-brand-600">
            <Spinner />
          </div>
        ))}

        {!penuh && (
          <>
            <Tile icon={Camera} label="Kamera" error={error} onClick={() => kameraRef.current?.click()} />
            <Tile icon={Images} label="Galeri" error={error} onClick={() => galeriRef.current?.click()} />
          </>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between text-xs">
        <span className={error ? 'font-medium text-red-600' : 'text-slate-500'}>{error || hint}</span>
        <span className="font-medium text-slate-500">{fotos.length}/{MAX_FOTO}</span>
      </div>
    </div>
  );
}