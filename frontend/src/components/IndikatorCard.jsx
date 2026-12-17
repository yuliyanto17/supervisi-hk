import { AnimatePresence, motion } from 'framer-motion';
import { Check, Minus, X } from 'lucide-react';
import { NA } from '../lib/skor.js';
import { Notice, cn, tone } from './ui.jsx';

function Opsi({ label, warna, icon: Icon, aktif, onClick }) {
  return (
    <button
      type="button" role="radio" aria-checked={aktif} onClick={onClick}
      className={cn(
        'flex min-h-14 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold ring-1 transition active:scale-95',
        aktif ? tone(warna).solid : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
      )}
    >
      <Icon className={cn('size-4 shrink-0', !aktif && tone(warna).icon)} />
      <span className="leading-tight">{label}</span>
    </button>
  );
}

export default function IndikatorCard({ indikator, nomor, value, catatan, onChange, onCatatan, error }) {
  const dipilih = indikator.opsi.find((o) => o.id === value);
  const temuan = !!dipilih?.is_temuan;
  const terjawab = value !== undefined;

  return (
    <div
      id={`ind-${indikator.id}`}
      className={cn(
        'rounded-2xl bg-white p-4 shadow-sm ring-1 transition',
        error && !terjawab ? 'ring-2 ring-red-400' : 'ring-slate-200/70'
      )}
    >
      <div className="mb-3 flex items-center gap-3">
        <span
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold',
            terjawab ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
          )}
        >
          {terjawab ? <Check className="size-4" /> : nomor}
        </span>
        <h3 className="font-semibold text-slate-800">{indikator.nama}</h3>
      </div>

      <div role="radiogroup" aria-label={indikator.nama} className="grid gap-2"
           style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(6rem, 1fr))' }}>
        {indikator.opsi.map((o) => (
          <Opsi
            key={o.id} label={o.label} warna={o.warna}
            icon={o.is_temuan ? X : Check} aktif={value === o.id}
            onClick={() => onChange(o.id)}
          />
        ))}
        {indikator.boleh_na && (
          <Opsi label="Tidak ada" warna="abu" icon={Minus} aktif={value === NA} onClick={() => onChange(NA)} />
        )}
      </div>

      <AnimatePresence initial={false}>
        {temuan && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden"
          >
            <div className="space-y-2 pt-3">
              <Notice>Temuan ini otomatis masuk ke daftar <b>tindak lanjut</b>.</Notice>
              <input
                value={catatan ?? ''} onChange={(e) => onCatatan(e.target.value)} maxLength={255}
                placeholder="Jelaskan temuan (opsional)"
                className="h-11 w-full rounded-xl bg-white px-3 text-base outline-none ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}