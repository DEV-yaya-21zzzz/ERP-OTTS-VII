const router = require('express').Router();
const ctrl = require('../controllers/invoiceController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/report', ctrl.report);
router.get('/accountant-summary', ctrl.accountantSummary);
router.get('/', ctrl.list);
router.get('/:id', ctrl.get);
router.post('/', ctrl.create);
router.post('/:id/return', ctrl.returnInvoice);
router.patch('/:id/delivery', ctrl.updateDelivery);

module.exports = router;
