const router = require('express').Router();
const ctrl = require('../controllers/productController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.list);
router.get('/:id', ctrl.get);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', requireRole('admin'), ctrl.remove);
router.post('/:id/freeze', ctrl.freeze);
router.post('/:id/unfreeze', ctrl.unfreeze);
router.post('/:id/decrement', ctrl.decrement);

module.exports = router;
