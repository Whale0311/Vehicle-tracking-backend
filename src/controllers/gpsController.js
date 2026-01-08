// src/controllers/gpsController.js
const db = require('../config/database');

// Receive GPS data from ESP32
exports.receiveGpsData = async (req, res) => {
  try {
    const { latitude, longitude, altitude, speed, device_id } = req.body;

    // Validation
    if (!latitude || !longitude) {
      return res.status(400).json({ 
        error: 'Missing required fields: latitude and longitude' 
      });
    }

    // Validate coordinates
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return res.status(400).json({ 
        error: 'Invalid coordinates' 
      });
    }

    // Insert into database
    const result = await db.query(
      `INSERT INTO gps_data (latitude, longitude, altitude, speed, device_id, timestamp) 
       VALUES ($1, $2, $3, $4, $5, NOW()) 
       RETURNING *`,
      [latitude, longitude, altitude || null, speed || null, device_id || 'unknown']
    );

    // --- CẬP NHẬT REAL-TIME (SOCKET.IO) ---
    const io = req.app.get('socketio'); 
    if (io) {
      // Gửi dữ liệu GPS mới đến tất cả các client
      io.emit('location_update', result.rows[0]); 
    }
    // ------------------------------------

    res.status(201).json({
      success: true,
      message: 'GPS data received successfully',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error receiving GPS data:', error);
    res.status(500).json({ 
      error: 'Failed to save GPS data',
      message: error.message 
    });
  }
};

// Get latest GPS location
exports.getLatestLocation = async (req, res) => {
  try {
    const { device_id } = req.query;
    
    let query = `SELECT * FROM gps_data`;
    let params = [];

    if (device_id) {
      query += ` WHERE device_id = $1`;
      params.push(device_id);
    }

    query += ` ORDER BY timestamp DESC LIMIT 1`;

    const result = await db.query(query, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ 
        error: 'No GPS data found' 
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error fetching latest location:', error);
    res.status(500).json({ 
      error: 'Failed to fetch location',
      message: error.message 
    });
  }
};

// Get GPS history with pagination
exports.getGpsHistory = async (req, res) => {
  try {
    const { 
      device_id, 
      limit = 100, 
      offset = 0,
      start_date,
      end_date 
    } = req.query;

    let query = `SELECT * FROM gps_data WHERE 1=1`;
    let params = [];
    let paramIndex = 1;

    if (device_id) {
      query += ` AND device_id = $${paramIndex}`;
      params.push(device_id);
      paramIndex++;
    }

    if (start_date) {
      query += ` AND timestamp >= $${paramIndex}`;
      params.push(start_date);
      paramIndex++;
    }

    if (end_date) {
      query += ` AND timestamp <= $${paramIndex}`;
      params.push(end_date);
      paramIndex++;
    }

    query += ` ORDER BY timestamp DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await db.query(query, params);

    // Get total count
    let countQuery = `SELECT COUNT(*) FROM gps_data WHERE 1=1`;
    let countParams = [];
    let countIndex = 1;

    if (device_id) {
      countQuery += ` AND device_id = $${countIndex}`;
      countParams.push(device_id);
      countIndex++;
    }

    if (start_date) {
      countQuery += ` AND timestamp >= $${countIndex}`;
      countParams.push(start_date);
      countIndex++;
    }

    if (end_date) {
      countQuery += ` AND timestamp <= $${countIndex}`;
      countParams.push(end_date);
    }

    const countResult = await db.query(countQuery, countParams);

    res.json({
      success: true,
      data: result.rows,
      pagination: {
        total: parseInt(countResult.rows[0].count),
        limit: parseInt(limit),
        offset: parseInt(offset),
        pages: Math.ceil(countResult.rows[0].count / limit)
      }
    });
  } catch (error) {
    console.error('Error fetching GPS history:', error);
    res.status(500).json({ 
      error: 'Failed to fetch GPS history',
      message: error.message 
    });
  }
};

// Get GPS track (all points for a specific device/time range)
// ✅ KHẮC PHỤC LỖI THIẾU ĐIỂM CUỐI CÙNG
exports.getGpsTrack = async (req, res) => {
  try {
    const { device_id, start_date, end_date } = req.query;

    if (!device_id || !start_date || !end_date) {
      return res.status(400).json({ error: 'device_id, start_date, and end_date are required' });
    }
    
    // --- SỬA LỖI LỌC THỜI GIAN ---
    // Nối thêm 1 mili giây (0.001s) vào end_date để đảm bảo không bỏ sót điểm cuối
    const adjusted_end_date = new Date(new Date(end_date).getTime() + 1).toISOString();
    // ------------------------------------------

    let query = `
      SELECT latitude, longitude, altitude, speed, timestamp
      FROM gps_data
      WHERE device_id = $1
      AND timestamp >= $2
      AND timestamp <= $3 
    `;
    const params = [device_id, start_date, adjusted_end_date];
    
    // Lấy toàn bộ điểm, đảm bảo thứ tự đúng
    query += ` ORDER BY timestamp ASC`;

    const result = await db.query(query, params);

    // Nếu không có dữ liệu
    if (result.rows.length === 0) {
      return res.json({ success: true, track: [], count: 0, message: 'No GPS data found in range' });
    }

    // Định dạng lại dữ liệu trả về cho frontend
    const formatted = result.rows.map(p => ({
      lat: parseFloat(p.latitude),
      lng: parseFloat(p.longitude),
      speed: p.speed || 0,
      timestamp: p.timestamp
    }));

    res.json({
      success: true,
      track: formatted,
      count: formatted.length
    });
  } catch (error) {
    console.error('Error fetching GPS track:', error);
    res.status(500).json({ error: 'Failed to fetch GPS track', message: error.message });
  }
};
