import { useQuery } from '@tanstack/react-query';
import { api } from './api.js';

const LAMA = 10 * 60 * 1000;

export const useKategori = () =>
  useQuery({ queryKey: ['kategori'], queryFn: () => api.get('/ref/kategori-skor'), staleTime: LAMA });

export const usePetugas = () =>
  useQuery({ queryKey: ['petugas'], queryFn: () => api.get('/ref/petugas'), staleTime: 5 * 60 * 1000 });

export const useShift = () =>
  useQuery({ queryKey: ['shift'], queryFn: () => api.get('/ref/shift'), staleTime: LAMA });

export const useIndikator = (templateId) =>
  useQuery({
    queryKey: ['indikator', templateId],
    queryFn: () => api.get(`/ref/template/${templateId}/indikator`),
    enabled: !!templateId,
    staleTime: LAMA,
  });

export const useAreaList = () =>
  useQuery({ queryKey: ['ref', 'area'], queryFn: () => api.get('/ref/area'), staleTime: 5 * 60_000 });

export const useAreaTersupervisi = (shiftId) =>
  useQuery({
    queryKey: ['ref', 'area-tersupervisi', shiftId ?? null],   // hanya nilai primitif
    queryFn: () => api.get('/ref/area-tersupervisi', { shift_id: shiftId }),
    enabled: !!shiftId,
  });

export const useLookerUrl = (aktif) =>
  useQuery({
    queryKey: ['config', 'looker'],
    queryFn: () => api.get('/config/looker'),
    enabled: !!aktif,
    staleTime: 5 * 60_000,
  });

export const useTipeArea = () =>
  useQuery({ queryKey: ['tipe-area'], queryFn: () => api.get('/ref/tipe-area'), staleTime: LAMA });

// Bangsal + ruangan dari SIMRS: [{ kode_bangsal, nama_bangsal, ruang: [{ kode_ruang, nama_ruang }] }]
export const useBangsal = (aktif = true) =>
  useQuery({ queryKey: ['ref', 'bangsal'], queryFn: () => api.get('/ref/bangsal'), staleTime: LAMA, enabled: !!aktif });

// Pekerjaan kebersihan CS yang belum diunggah foto sesudahnya
export const useKebersihanProses = () =>
  useQuery({ queryKey: ['kebersihan', 'proses'], queryFn: () => api.get('/kebersihan/proses'), staleTime: 15_000 });

export const useCheckerList = () =>
  useQuery({ queryKey: ['checker-list'], queryFn: () => api.get('/ref/checker'), staleTime: LAMA });
// Detail satu pekerjaan kebersihan CS (dengan foto sebelum & sesudah)
export const useKebersihanDetail = (id) =>
  useQuery({ queryKey: ['kebersihan', 'detail', String(id)], queryFn: () => api.get(`/kebersihan/${id}`), enabled: !!id });

// Pekerjaan CS hari ini yang belum di-cross-check supervisi (beranda supervisi)
export const useKebersihanPerluCek = (aktif = true) =>
  useQuery({
    queryKey: ['kebersihan', 'perlu-cek'],
    queryFn: () => api.get('/kebersihan/perlu-cek'),
    enabled: !!aktif,
    refetchInterval: 60_000,
  });

// Temuan untuk portal CS. status: BELUM (open + proses) | SELESAI (14 hari terakhir)
export const useTindakLanjutCs = (status) =>
  useQuery({
    queryKey: ['tl', 'cs', status],
    queryFn: () => api.get('/tindak-lanjut/cs', { status }),
    staleTime: 30_000,
  });

export const useTindakLanjutDetail = (id) =>
  useQuery({ queryKey: ['tl', 'detail', String(id)], queryFn: () => api.get(`/tindak-lanjut/${id}`), enabled: !!id });
