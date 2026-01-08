// src/routes/tripRoutes.js
const express = require('express');
const router = express.Router();
const tripController = require('../controllers/tripController');

// GET: Get current trip for a vehicle
router.get('/current/:vehicleId', tripController.getCurrentTrip);

// GET: Get trip history for a vehicle
router.get('/history/:vehicleId', tripController.getTripHistory);

// THÊM MỚI: Get detailed GPS track for a specific trip
router.get('/details/:vehicleId', tripController.getTripDetails);

module.exports = router;
