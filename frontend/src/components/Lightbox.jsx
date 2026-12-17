import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

export function FotoGrid({ urls, onOpen }) {
  if (!urls?.length) return <p className="text-sm text-slate-400">Belum ada foto</p>;
  return (
    <div className="grid grid-cols-3 gap-2">
      {urls.map((u, i) => (
        <button key={u} type="button" onClick={() => onOpen(u)}
                className="aspect-square overflow-hidden rounded-xl ring-1 ring-slate-200">
          <img src={u} loading="lazy" alt={`Foto ${i + 1}`} className="size-full object-cover transition hover:scale-105" />
        </button>
      ))}
    </div>
  );
}

export default function Lightbox({ src, onClose }) {
  useEffect(() => {
    if (!src) return;
    const h = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [src, onClose]);

  return (
    <AnimatePresence>
      {src && (
        <motion.div
          key="lightbox" data-lightbox onClick={onClose}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] grid place-items-center bg-black/90 p-4"
        >
          <img src={src} alt="Foto" className="max-h-full max-w-full rounded-lg object-contain" />
          <button type="button" aria-label="Tutup"
                  className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur">
            <X className="size-6" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}