import { Router } from 'express';
import { query } from '../../config/db.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/http.js';

const router = Router();

router.get('/area-qr', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  res.json(await query(`
    SELECT a.id, a.kode_area, a.nama_area, a.gedung, a.lantai, ta.nama AS tipe_area,
           LOWER(CAST(a.qr_token AS VARCHAR(36))) AS qr_token
    FROM area a JOIN tipe_area ta ON ta.id = a.tipe_area_id
    WHERE a.is_active = 1
    ORDER BY ta.nama, a.nama_area`));
}));

export default router;