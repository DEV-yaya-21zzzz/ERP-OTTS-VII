const router = require('express').Router();
const ctrl = require('../controllers/supplierController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.list);
router.get('/purchases', ctrl.listPurchases);
router.get('/:id', ctrl.get);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', requireRole('admin'), ctrl.remove);
router.post('/purchases', ctrl.createPurchase);
router.post('/purchases/:id/settle', ctrl.settlePurchase);

module.exports = router;
