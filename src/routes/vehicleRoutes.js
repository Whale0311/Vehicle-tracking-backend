// src/routes/vehicleRoutes.js
const express = require('express');
const router = express.Router();
const vehicleController = require('../controllers/vehicleController');

// GET: Get all vehicles
router.get('/', vehicleController.getAllVehicles);

// GET: Get specific vehicle info
router.get('/:vehicleId', vehicleController.getVehicle);

// GET: Get vehicle location
router.get('/:vehicleId/location', vehicleController.getVehicleLocation);

module.exports = router;