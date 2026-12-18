const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/customerController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', ctrl.list);
router.post('/', ctrl.create);

module.exports = router;
