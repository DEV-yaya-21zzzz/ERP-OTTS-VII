'use strict';

const router = require('express').Router();
const ctrl = require('../controllers/invoiceTemplateController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.list);
router.put('/defaults', ctrl.updateDefaults);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);

module.exports = router;
