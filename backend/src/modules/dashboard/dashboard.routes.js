import { Router } from 'express';
import { query } from '../../config/db.js';
import { asyncHandler } from '../../utils/http.js';

const router = Router();

// Progres hari ini: per shift, berapa area sudah disupervisi dan mana yang belum
router.get('/progres', asyncHandler(async (req, res) => {
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM area WHERE is_active = 1`);
  const [{ tanggal }] = await query(`SELECT CONVERT(VARCHAR(10), SYSDATETIME(), 23) AS tanggal`);
  const shifts = await query(`
    SELECT id, nama,
           CONVERT(VARCHAR(5), jam_mulai, 108)   AS jam_mulai,
           CONVERT(VARCHAR(5), jam_selesai, 108) AS jam_selesai
    FROM shift ORDER BY jam_mulai`);

  const hasil = [];
  for (const s of shifts) {
    const belum = await query(`
      SELECT a.id, a.nama_area
      FROM area a
      WHERE a.is_active = 1
        AND NOT EXISTS (
          SELECT 1 FROM supervisi sv
          WHERE sv.area_id = a.id AND sv.shift_id = @shiftId
            AND sv.is_deleted = 0 AND sv.tanggal = CAST(SYSDATETIME() AS DATE))
      ORDER BY a.nama_area`, { shiftId: s.id });
    hasil.push({ ...s, total, sudah: total - belum.length, belum });
  }
  res.json({ tanggal, total_area: total, shift: hasil });
}));

export default router;