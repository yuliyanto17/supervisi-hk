import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/db.js';
import { asyncHandler, HttpError } from '../../utils/http.js';
import { getShifts } from '../referensi/referensi.routes.js';

const router = Router();

const SELECT_AREA = `
    SELECT a.id, a.kode_area, a.nama_area, a.gedung, a.lantai,
           t.id AS tipe_area_id, t.kode AS tipe_kode, t.nama AS tipe_nama, t.template_id
    FROM area a JOIN tipe_area t ON t.id = a.tipe_area_id`;

// Info area dipilih dari halaman Input (tanpa QR per area)
router.get('/area/:id', asyncHandler(async (req, res) => {
  const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);
  const [area] = await query(`${SELECT_AREA} WHERE a.id = @id AND a.is_active = 1`, { id });
  if (!area) throw new HttpError(404, 'Area tidak ditemukan atau sudah nonaktif');
  res.json(await infoArea(area));
}));

// Dipanggil saat QR area dipindai (publik)
router.get('/:token', asyncHandler(async (req, res) => {
  const { token } = z.object({ token: z.string().uuid() }).parse(req.params);
  const [area] = await query(`${SELECT_AREA} WHERE a.qr_token = @token AND a.is_active = 1`, { token });
  if (!area) throw new HttpError(404, 'QR tidak dikenali atau area sudah nonaktif');
  res.json(await infoArea(area));
}));

async function infoArea(area) {

  // Selasar/Toilet/Bangsal -> ceklis tetap. Penunjang -> supervisor memilih.
  // Template yang belum punya indikator aktif tidak ditawarkan (misal ceklis bangsal belum diisi).
  const ADA_INDIKATOR = `EXISTS (SELECT 1 FROM indikator i WHERE i.template_id = t.id AND i.is_active = 1)`;
  const pilihan = area.template_id
    ? await query(`SELECT id, kode, nama FROM template_ceklis t WHERE id = @id AND ${ADA_INDIKATOR}`, { id: area.template_id })
    : await query(`SELECT id, kode, nama FROM template_ceklis t WHERE ${ADA_INDIKATOR} ORDER BY id`);
  if (!pilihan.length) {
    throw new HttpError(409, `Ceklis untuk ${area.tipe_nama} belum memiliki indikator. Hubungi admin.`);
  }

  const [terakhir] = await query(`
    SELECT TOP 1 s.id, s.waktu_supervisi, s.total_skor, s.jumlah_temuan,
           p.nama AS petugas, sh.nama AS shift,
           (SELECT TOP 1 k.nama FROM kategori_skor k
             WHERE s.total_skor >= k.batas_min ORDER BY k.batas_min DESC) AS kategori
    FROM supervisi s
    JOIN petugas p ON p.id = s.petugas_id
    JOIN shift sh  ON sh.id = s.shift_id
    WHERE s.area_id = @areaId AND s.is_deleted = 0
    ORDER BY s.waktu_supervisi DESC`, { areaId: area.id });

  const shifts = await getShifts();
  const shiftDefault = shifts.find((s) => s.is_default);

  const [duplikat] = await query(`
    SELECT TOP 1 waktu_supervisi
    FROM supervisi
    WHERE area_id = @areaId AND shift_id = @shiftId
      AND tanggal = CAST(SYSDATETIME() AS DATE) AND is_deleted = 0
    ORDER BY waktu_supervisi DESC`, { areaId: area.id, shiftId: shiftDefault.id });

  return {
    area: {
      id: area.id, kode_area: area.kode_area, nama_area: area.nama_area,
      gedung: area.gedung, lantai: area.lantai,
      tipe: { id: area.tipe_area_id, kode: area.tipe_kode, nama: area.tipe_nama },
    },
    template: { pilih_manual: !area.template_id, pilihan },
    shift_default: shiftDefault,
    terakhir: terakhir ?? null,
    sudah_dicek_shift_ini: duplikat?.waktu_supervisi ?? null,
  };
}

export default router;