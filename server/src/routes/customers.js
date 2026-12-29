const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/customerController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.list);
router.get('/:id', ctrl.get);
router.get('/:id/history', ctrl.history);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', requireRole('admin'), ctrl.remove);
router.post('/:id/payments', ctrl.recordPayment);
router.put('/:id/payments/:paymentId', ctrl.editPayment);
router.post('/:id/payments/:paymentId/void', ctrl.voidPayment);
router.post('/:id/adjustments', ctrl.recordAdjustment);
router.post('/:id/redeem-points', ctrl.redeemPoints);

module.exports = router;
