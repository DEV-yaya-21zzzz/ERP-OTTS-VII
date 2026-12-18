const express = require('express');
const router = express.Router();
const authCtrl = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

router.get('/status', authCtrl.status);
router.post('/setup', authCtrl.setup);
router.post('/login', authCtrl.login);
router.get('/me', requireAuth, authCtrl.me);
router.put('/credentials', requireAuth, authCtrl.updateCredentials);

module.exports = router;
