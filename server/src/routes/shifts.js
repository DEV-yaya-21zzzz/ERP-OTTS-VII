'use strict';

const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/shiftController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/current', ctrl.current);
router.get('/', ctrl.list);
router.post('/open', ctrl.open);
router.post('/:id/movement', ctrl.addMovement);
router.post('/:id/close', ctrl.close);

module.exports = router;
