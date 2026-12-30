const router = require('express').Router();
const ctrl = require('../controllers/printController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/printers', ctrl.getPrinters);
router.get('/settings', ctrl.getSettings);
router.put('/settings', requireRole('admin'), ctrl.saveSettings);
router.get('/jobs', ctrl.getJobs);
router.post('/jobs/:id/retry', ctrl.retryJob);
router.delete('/jobs', requireRole('admin'), ctrl.clearJobs);
router.get('/jobs/:id/file', ctrl.downloadJobFile);

router.post('/invoice', ctrl.printInvoice);
router.post('/custom', ctrl.printCustomDocument);
router.post('/zreport', ctrl.printZReport);
router.post('/labels', ctrl.printLabels);
router.post('/test', requireRole('admin'), ctrl.printTest);
router.get('/save-preview', ctrl.previewSavePath);
router.get('/save-preview-custom', ctrl.previewCustomSavePath);
router.post('/export', ctrl.exportDocument);
router.post('/export-custom', ctrl.exportCustomDocument);

router.get('/pdf/invoice/:id', ctrl.invoicePdf);
router.get('/pdf/custom/:id', ctrl.customDocPdf);
router.get('/pdf/zreport', ctrl.zreportPdf);
router.get('/pdf/customer/:id', ctrl.customerStatementPdf);
router.get('/pdf/supplier/:id', ctrl.supplierStatementPdf);
router.get('/pdf/payment/:entityType/:paymentId', ctrl.paymentReceiptPdf);
router.get('/pdf/labels', ctrl.labelsPdf);
router.get('/pdf/promo-poster', ctrl.promoPosterPdf);
router.get('/pdf/stock-report', ctrl.stockReportPdf);

module.exports = router;
