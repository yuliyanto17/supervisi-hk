import { Router } from 'express';
import { env } from '../../config/env.js';
import { authenticate } from '../../middlewares/auth.js';

const router = Router();

// Link dashboard Looker Studio (diatur lewat LOOKER_URL di .env).
// Hanya untuk checker/admin yang sudah memilih nama.
router.get('/looker', authenticate, (req, res) => {
  res.json({ url: env.LOOKER_URL || null });
});

export default router;
