const router = require('express').Router();
const ctrl = require('../controllers/invoiceController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/report', ctrl.report);
router.get('/', ctrl.list);
router.get('/:id', ctrl.get);
router.post('/', ctrl.create);

module.exports = router;
