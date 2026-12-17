import { useCallback, useEffect, useRef, useState } from 'react';

export function useDebounced(value, ms = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// State foto + pembersihan URL preview
export function useFotos(max = 5) {
  const [fotos, setFotos] = useState([]);
  const ref = useRef(fotos);
  ref.current = fotos;
  useEffect(() => () => ref.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  const add = useCallback((items) => setFotos((p) => [...p, ...items].slice(0, max)), [max]);
  const remove = useCallback((id) => setFotos((p) => {
    const f = p.find((x) => x.id === id);
    if (f) URL.revokeObjectURL(f.url);
    return p.filter((x) => x.id !== id);
  }), []);
  const clear = useCallback(() => setFotos((p) => {
    p.forEach((f) => URL.revokeObjectURL(f.url));
    return [];
  }), []);
  return { fotos, add, remove, clear };
}