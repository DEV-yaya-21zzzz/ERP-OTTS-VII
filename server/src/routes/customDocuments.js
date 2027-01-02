'use strict';

const router = require('express').Router();
const ctrl = require('../controllers/customDocumentController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/low-stock-suggestions', ctrl.lowStockSuggestions);
router.get('/', ctrl.list);
router.get('/:id', ctrl.get);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.patch('/:id/status', ctrl.updateStatus);
router.patch('/:id/items/:itemId/check', ctrl.toggleItemCheck);
router.post('/:id/duplicate', ctrl.duplicate);
router.post('/:id/convert-to-invoice', ctrl.convertToInvoice);
router.post('/:id/convert-to-purchase', requireRole('admin'), ctrl.convertToPurchase);
router.delete('/:id', requireRole('admin'), ctrl.remove);

module.exports = router;
