const router = require('express').Router();
const ctrl = require('../controllers/expenseController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.delete('/:id', requireRole('admin'), ctrl.remove);

module.exports = router;
