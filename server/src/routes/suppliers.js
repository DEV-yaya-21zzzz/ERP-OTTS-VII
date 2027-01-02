const router = require('express').Router();
const ctrl = require('../controllers/supplierController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.list);
router.get('/purchases', ctrl.listPurchases);
router.get('/:id', ctrl.get);
router.get('/:id/history', ctrl.history);
router.post('/', requireRole('admin'), ctrl.create);
router.put('/:id', requireRole('admin'), ctrl.update);
router.delete('/:id', requireRole('admin'), ctrl.remove);
router.post('/purchases', requireRole('admin'), ctrl.createPurchase);
router.post('/purchases/:id/settle', requireRole('admin'), ctrl.settlePurchase);
router.post('/:id/payments', requireRole('admin'), ctrl.recordPayment);
router.put('/:id/payments/:paymentId', requireRole('admin'), ctrl.editPayment);
router.post('/:id/payments/:paymentId/void', requireRole('admin'), ctrl.voidPayment);
router.post('/:id/adjustments', requireRole('admin'), ctrl.recordAdjustment);

module.exports = router;
