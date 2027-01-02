'use strict';

const router = require('express').Router();
const ctrl = require('../controllers/invoiceTemplateController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.list);
router.put('/defaults', requireRole('admin'), ctrl.updateDefaults);
router.post('/', requireRole('admin'), ctrl.create);
router.put('/:id', requireRole('admin'), ctrl.update);
router.delete('/:id', requireRole('admin'), ctrl.remove);

module.exports = router;
