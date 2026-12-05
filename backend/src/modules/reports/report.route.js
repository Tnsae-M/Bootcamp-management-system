import express from 'express';
import * as controller from './report.controller.js';
import { authGuard, roleGuard } from '../../middleware/role.guard.js';

const router = express.Router();

const ADMIN_ROLES = ["SUPER_ADMIN", "DIVISION_ADMIN", "ADMIN"];

router.use(authGuard);
router.get('/', roleGuard(ADMIN_ROLES), controller.getReports);
router.get('/analytics', roleGuard(ADMIN_ROLES), controller.getAnalytics);
router.post('/', roleGuard(ADMIN_ROLES), controller.createReport);
router.get('/:id', roleGuard(ADMIN_ROLES), controller.getReport);
router.put('/:id', roleGuard(ADMIN_ROLES), controller.updateReport);
router.delete('/:id', roleGuard(['SUPER_ADMIN']), controller.deleteReport);

export default router;
