const express = require('express');
const router = express.Router();
const authCtrl = require('../controllers/authController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.get('/status', authCtrl.status);
router.post('/setup', authCtrl.setup);
router.post('/login', authCtrl.login);
router.get('/me', requireAuth, authCtrl.me);
router.put('/credentials', requireAuth, authCtrl.updateCredentials);

router.get('/users', requireAuth, requireRole('admin'), authCtrl.listUsers);
router.post('/users', requireAuth, requireRole('admin'), authCtrl.createUser);
router.put('/users/:id', requireAuth, requireRole('admin'), authCtrl.updateUser);
router.delete('/users/:id', requireAuth, requireRole('admin'), authCtrl.deleteUser);

module.exports = router;
