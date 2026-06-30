const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/registration.controller');

router.get('/stats', ctrl.stats);
router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.post('/:id/checkin', ctrl.checkin);
router.post('/:id/undo', ctrl.undo);

module.exports = router;
