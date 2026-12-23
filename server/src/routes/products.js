const router = require('express').Router();
const ctrl = require('../controllers/productController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/meta', ctrl.meta);
router.get('/by-barcode/:barcode', ctrl.byBarcode);
router.get('/export.csv', ctrl.exportCsv);
router.get('/import-template.csv', ctrl.importTemplateCsv);
router.post('/import/parse-xlsx', ctrl.parseXlsx);
router.post('/import/preview', ctrl.importPreview);
router.post('/import', ctrl.importBulk);
router.post('/generate-barcodes', ctrl.generateBarcodes);

router.get('/', ctrl.list);
router.get('/:id', ctrl.get);
router.get('/:id/movements', ctrl.movements);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.post('/:id/approve', requireRole('admin'), ctrl.approve);
router.post('/:id/adjust', ctrl.adjust);
router.delete('/:id', requireRole('admin'), ctrl.remove);
router.post('/:id/freeze', ctrl.freeze);
router.post('/:id/unfreeze', ctrl.unfreeze);
router.post('/:id/decrement', ctrl.decrement);

module.exports = router;
