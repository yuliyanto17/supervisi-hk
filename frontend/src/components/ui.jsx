import { motion } from 'framer-motion';
import { ChevronDown, Info, RefreshCw } from 'lucide-react';

export const cn = (...a) => a.filter(Boolean).join(' ');

/* ---------- warna (nama warna dari database -> kelas Tailwind) ---------- */
const TONE = {
  hijau: {
    soft: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    solid: 'bg-emerald-500 text-white ring-emerald-500 shadow-md shadow-emerald-500/30',
    text: 'text-emerald-600', stroke: 'stroke-emerald-500', icon: 'text-emerald-500',
  },
  kuning: {
    soft: 'bg-amber-50 text-amber-700 ring-amber-200',
    solid: 'bg-amber-500 text-white ring-amber-500 shadow-md shadow-amber-500/30',
    text: 'text-amber-600', stroke: 'stroke-amber-500', icon: 'text-amber-500',
  },
  merah: {
    soft: 'bg-red-50 text-red-700 ring-red-200',
    solid: 'bg-red-500 text-white ring-red-500 shadow-md shadow-red-500/30',
    text: 'text-red-600', stroke: 'stroke-red-500', icon: 'text-red-500',
  },
  abu: {
    soft: 'bg-slate-100 text-slate-600 ring-slate-200',
    solid: 'bg-slate-600 text-white ring-slate-600 shadow-md shadow-slate-500/30',
    text: 'text-slate-500', stroke: 'stroke-slate-400', icon: 'text-slate-400',
  },
};
export const tone = (w) => TONE[w] ?? TONE.abu;

/* ---------- tombol ---------- */
const base =
  'inline-flex items-center justify-center font-semibold transition active:scale-[0.97] select-none disabled:cursor-not-allowed disabled:opacity-50';
const variants = {
  primary: 'bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/25 hover:from-brand-600',
  secondary: 'bg-white text-slate-700 ring-1 ring-slate-200 shadow-sm hover:bg-slate-50',
  ghost: 'text-slate-600 hover:bg-slate-100',
};
const sizes = {
  sm: 'h-9 gap-1.5 rounded-xl px-3 text-sm',
  md: 'h-11 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-14 gap-2.5 rounded-2xl px-5 text-base',
};
export const btn = (variant = 'primary', size = 'md', extra) =>
  cn(base, variants[variant], sizes[size], extra);

export function Spinner({ className }) {
  return (
    <span
      className={cn('inline-block size-5 animate-spin rounded-full border-2 border-current border-t-transparent', className)}
    />
  );
}

export function Button({ variant, size, loading, icon: Icon, className, children, disabled, ...props }) {
  return (
    <button type="button" className={btn(variant, size, className)} disabled={disabled || loading} {...props}>
      {loading ? <Spinner /> : Icon && <Icon className="size-5" />}
      {children}
    </button>
  );
}

/* ---------- layout & teks ---------- */
export const Card = ({ className, ...p }) => (
  <div className={cn('rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70', className)} {...p} />
);

export function Badge({ warna = 'abu', className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
        tone(warna).soft, className
      )}
    >
      {children}
    </span>
  );
}

export const Skeleton = ({ className }) => (
  <div className={cn('animate-pulse rounded-xl bg-slate-200/70', className)} />
);

export function FadeUp({ delay = 0, className, children }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

export function Notice({ tone: t = 'kuning', children }) {
  return (
    <div className={cn('flex items-start gap-2.5 rounded-xl p-3 text-sm ring-1 ring-inset', tone(t).soft)}>
      <Info className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <Card className="mx-auto mt-10 max-w-md p-8 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-50 text-red-500">
        <Info className="size-7" />
      </div>
      <p className="mt-4 font-semibold text-slate-800">{message || 'Terjadi kesalahan'}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-5" icon={RefreshCw} onClick={onRetry}>
          Coba lagi
        </Button>
      )}
    </Card>
  );
}

/* ---------- form ---------- */
export function Field({ label, required, hint, error, children }) {
  return (
    <div>
      <div className="mb-1.5 text-sm font-semibold text-slate-700">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </div>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}

// text-base (16px) mencegah iOS memperbesar layar saat fokus
export function Select({ className, children, ...props }) {
  return (
    <div className="relative">
      <select
        className={cn(
          'h-12 w-full appearance-none rounded-xl bg-white pl-4 pr-10 text-base text-slate-800 outline-none ring-1 ring-slate-300 transition focus:ring-2 focus:ring-brand-500',
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
    </div>
  );
}

export function Textarea({ className, ...props }) {
  return (
    <textarea
      className={cn(
        'w-full rounded-xl bg-white px-4 py-3 text-base text-slate-800 outline-none ring-1 ring-slate-300 transition placeholder:text-slate-400 focus:ring-2 focus:ring-brand-500',
        className
      )}
      {...props}
    />
  );
}

// options: [{ value, label, sub }]
export function Segmented({ options, value, onChange }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(7rem, 1fr))' }}>
      {options.map((o) => {
        const aktif = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={aktif}
            onClick={() => onChange(o.value)}
            className={cn(
              'rounded-xl px-3 py-2.5 text-left ring-1 transition active:scale-[0.97]',
              aktif
                ? 'bg-brand-600 text-white shadow-md shadow-brand-600/25 ring-brand-600'
                : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'
            )}
          >
            <div className="text-sm font-semibold">{o.label}</div>
            {o.sub && <div className={cn('text-xs', aktif ? 'text-brand-100' : 'text-slate-500')}>{o.sub}</div>}
          </button>
        );
      })}
    </div>
  );
}