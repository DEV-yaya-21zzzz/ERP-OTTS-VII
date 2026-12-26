const router = require('express').Router();
const ctrl = require('../controllers/supplierController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.list);
router.get('/purchases', ctrl.listPurchases);
router.get('/:id', ctrl.get);
router.get('/:id/history', ctrl.history);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', requireRole('admin'), ctrl.remove);
router.post('/purchases', ctrl.createPurchase);
router.post('/purchases/:id/settle', ctrl.settlePurchase);
router.post('/:id/payments', ctrl.recordPayment);
router.put('/:id/payments/:paymentId', ctrl.editPayment);
router.post('/:id/payments/:paymentId/void', ctrl.voidPayment);
router.post('/:id/adjustments', ctrl.recordAdjustment);

module.exports = router;
