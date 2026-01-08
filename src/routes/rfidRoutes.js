// src/routes/rfidRoutes.js
const express = require('express');
const router = express.Router();
const rfidController = require('../controllers/rfidController');

// POST: Receive RFID data from ESP32
router.post('/data', rfidController.receiveRfidData);

// GET: Get RFID scan history
router.get('/history', rfidController.getRfidHistory);

// GET: Get latest RFID scan
router.get('/latest', rfidController.getLatestRfidScan);

module.exports = router;
