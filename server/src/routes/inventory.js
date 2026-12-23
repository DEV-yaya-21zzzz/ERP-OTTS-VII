const router = require('express').Router();
const ctrl = require('../controllers/inventoryController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

// Alerts & Reports
router.get('/alerts', ctrl.alerts);
router.get('/report', ctrl.stockReport);
router.get('/report.csv', ctrl.stockReportCsv);

// Inventory Counts (الجرد)
router.get('/counts', ctrl.listCounts);
router.post('/counts', ctrl.createCount);
router.get('/counts/:id', ctrl.getCount);
router.post('/counts/:id/scan', ctrl.scanCountItem);
router.post('/counts/:id/pause', ctrl.pauseCount);
router.post('/counts/:id/resume', ctrl.resumeCount);
router.post('/counts/:id/cancel', ctrl.cancelCount);
router.post('/counts/:id/apply', requireRole('admin'), ctrl.applyCount);

// Movement Analytics
router.get('/movement', ctrl.movement);

// Promotions
router.get('/promotions', ctrl.listPromotions);
router.post('/promotions', requireRole('admin'), ctrl.createPromotion);
router.put('/promotions/:id', requireRole('admin'), ctrl.updatePromotion);
router.delete('/promotions/:id', requireRole('admin'), ctrl.deletePromotion);

// Label Reprint Queue
router.get('/reprints', ctrl.listReprints);
router.post('/reprints/mark-printed', ctrl.markReprintsPrinted);
router.post('/reprints/dismiss', ctrl.dismissReprints);

module.exports = router;
