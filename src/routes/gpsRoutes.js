// src/routes/gpsRoutes.js
const express = require('express');
const router = express.Router();
const gpsController = require('../controllers/gpsController');

// POST: Receive GPS data from ESP32
router.post('/data', gpsController.receiveGpsData);

// GET: Get latest GPS location
router.get('/latest', gpsController.getLatestLocation);

// GET: Get GPS history with pagination
router.get('/history', gpsController.getGpsHistory);

// GET: Get GPS track for mapping
router.get('/track', gpsController.getGpsTrack);

module.exports = router;