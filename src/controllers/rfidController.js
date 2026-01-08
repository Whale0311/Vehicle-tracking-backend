// src/controllers/rfidController.js
const db = require('../config/database');

// Receive RFID data from ESP32
exports.receiveRfidData = async (req, res) => {
  try {
    const { tag_id, latitude, longitude, device_id } = req.body;

    // 1. Cập nhật Validation
    if (!tag_id) {
      return res.status(400).json({ 
        error: 'Missing required fields: tag_id' 
      });
    }

    // 3. Cập nhật câu lệnh INSERT (xóa band_number)
    const result = await db.query(
      `INSERT INTO rfid_data (tag_id, latitude, longitude, device_id, timestamp) 
       VALUES ($1, $2, $3, $4, NOW()) 
       RETURNING *`,
      [
        tag_id, 
        latitude || null, 
        longitude || null, 
        device_id || 'unknown'
      ]
    );

    // --- THÊM MỚI (ĐỂ CẬP NHẬT REAL-TIME) ---
    // 1. Lấy io (Socket.IO server) từ app (đã set trong server.js)
    const io = req.app.get('socketio'); 
    if (io) {
      // 2. Gửi (emit) dữ liệu RFID mới đến tất cả các client
      io.emit('rfid_update', result.rows[0]); 
    }
    // --- KẾT THÚC THÊM MỚI ---

    res.status(201).json({
      success: true,
      message: 'RFID data received successfully',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error receiving RFID data:', error);
    res.status(500).json({ 
      error: 'Failed to save RFID data',
      message: error.message 
    });
  }
};

// Get RFID scan history
exports.getRfidHistory = async (req, res) => {
  try {
    const { 
      device_id,
      tag_id,
      limit = 100, 
      offset = 0,
      start_date,
      end_date 
    } = req.query;

    let query = `
      SELECT 
        rfid.*, 
        dr.name as driver_name 
      FROM rfid_data AS rfid
      LEFT JOIN drivers AS dr ON rfid.tag_id = dr.tag_id
      WHERE 1=1
    `;
    let params = [];
    let paramIndex = 1;

    if (device_id) {
      query += ` AND rfid.device_id = $${paramIndex}`;
      params.push(device_id);
      paramIndex++;
    }
    
    if (tag_id) {
      query += ` AND rfid.tag_id = $${paramIndex}`;
      params.push(tag_id);
      paramIndex++;
    }

    if (start_date) {
      query += ` AND rfid.timestamp >= $${paramIndex}`;
      params.push(start_date);
      paramIndex++;
    }

    if (end_date) {
      query += ` AND rfid.timestamp <= $${paramIndex}`;
      params.push(end_date);
      paramIndex++;
    }

    query += ` ORDER BY rfid.timestamp DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await db.query(query, params);

    // Get total count
    let countQuery = `SELECT COUNT(*) FROM rfid_data WHERE 1=1`;
    let countParams = [];
    let countIndex = 1;

    if (device_id) {
      countQuery += ` AND device_id = $${countIndex}`;
      countParams.push(device_id);
      countIndex++;
    }

    if (tag_id) {
      countQuery += ` AND tag_id = $${countIndex}`;
      countParams.push(tag_id);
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
    console.error('Error fetching RFID history:', error);
    res.status(500).json({ 
      error: 'Failed to fetch RFID history',
      message: error.message 
    });
  }
};

// Get latest RFID scan
exports.getLatestRfidScan = async (req, res) => {
  try {
    const { device_id } = req.query; 
    
    let query = `
      SELECT 
        rfid.*,
        dr.name as driver_name
      FROM rfid_data AS rfid
      LEFT JOIN drivers AS dr ON rfid.tag_id = dr.tag_id
      WHERE 1=1
    `;
    let params = [];
    let paramIndex = 1;

    if (device_id) {
      query += ` AND rfid.device_id = $${paramIndex}`;
      params.push(device_id);
      paramIndex++;
    }

    query += ` ORDER BY rfid.timestamp DESC LIMIT 1`;

    const result = await db.query(query, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ 
        error: 'No RFID data found' 
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error fetching latest RFID scan:', error);
    res.status(500).json({ 
      error: 'Failed to fetch RFID scan',
      message: error.message 
    });
  }
};
