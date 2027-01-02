const router = require('express').Router();
const ctrl = require('../controllers/settingsController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.get);
router.put('/', requireRole('admin'), ctrl.update);
router.put('/store', requireRole('admin'), ctrl.updateStore);
router.get('/diagnostics', ctrl.diagnostics);
router.get('/backup', requireRole('admin'), ctrl.exportBackup);
router.get('/sqlite-backup', requireRole('admin'), ctrl.downloadSqliteBackup);
router.post('/backup-now', requireRole('admin'), ctrl.backupNow);
router.get('/external-backup-status', requireRole('admin'), ctrl.externalBackupStatus);
router.delete('/prints-cache', requireRole('admin'), ctrl.clearPrintsCache);
router.post('/restore', requireRole('admin'), ctrl.restoreBackup);

module.exports = router;
