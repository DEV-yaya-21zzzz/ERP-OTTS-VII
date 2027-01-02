const router = require('express').Router();
const ctrl = require('../controllers/productController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/meta', ctrl.meta);
router.get('/by-barcode/:barcode', ctrl.byBarcode);
router.get('/export.csv', ctrl.exportCsv);
router.get('/import-template.csv', ctrl.importTemplateCsv);
router.post('/import/parse-xlsx', requireRole('admin'), ctrl.parseXlsx);
router.post('/import/preview', requireRole('admin'), ctrl.importPreview);
router.post('/import', requireRole('admin'), ctrl.importBulk);
router.post('/generate-barcodes', requireRole('admin'), ctrl.generateBarcodes);

router.get('/', ctrl.list);
router.get('/:id', ctrl.get);
router.get('/:id/movements', ctrl.movements);
router.post('/', requireRole('admin'), ctrl.create);
router.put('/:id', requireRole('admin'), ctrl.update);
router.post('/:id/approve', requireRole('admin'), ctrl.approve);
router.post('/:id/adjust', requireRole('admin'), ctrl.adjust);
router.delete('/:id', requireRole('admin'), ctrl.remove);
router.post('/:id/freeze', requireRole('admin'), ctrl.freeze);
router.post('/:id/unfreeze', requireRole('admin'), ctrl.unfreeze);
router.post('/:id/decrement', requireRole('admin'), ctrl.decrement);

module.exports = router;
