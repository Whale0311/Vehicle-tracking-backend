// src/controllers/tripController.js
const db = require('../config/database');

// --- HÀM 1: Lấy thông tin chuyến đi hiện tại (Giữ nguyên) ---
exports.getCurrentTrip = async (req, res) => {
  try {
    const { vehicleId } = req.params;

    const gpsResult = await db.query(
      `SELECT latitude, longitude, altitude, speed, timestamp
       FROM gps_data 
       WHERE device_id = $1 AND timestamp > NOW() - INTERVAL '24 hours'
       ORDER BY timestamp ASC`,
      [vehicleId]
    );

    const rfidResult = await db.query(
      `SELECT tag_id, latitude, longitude, timestamp
       FROM rfid_data 
       WHERE device_id = $1 AND timestamp > NOW() - INTERVAL '24 hours'
       ORDER BY timestamp ASC`,
      [vehicleId]
    );

    if (gpsResult.rows.length === 0) {
      return res.status(404).json({ error: 'No active trip found for this vehicle' });
    }

    const startTime = gpsResult.rows[0].timestamp;
    const endTime = gpsResult.rows[gpsResult.rows.length - 1].timestamp;
    const duration = (new Date(endTime) - new Date(startTime)) / 1000 / 60; 

    let totalDistance = 0;
    for (let i = 1; i < gpsResult.rows.length; i++) {
      const lat1 = parseFloat(gpsResult.rows[i - 1].latitude);
      const lon1 = parseFloat(gpsResult.rows[i - 1].longitude);
      const lat2 = parseFloat(gpsResult.rows[i].latitude);
      const lon2 = parseFloat(gpsResult.rows[i].longitude);
      totalDistance += calculateDistance(lat1, lon1, lat2, lon2);
    }

    const tripData = {
      vehicleId, status: 'active', startTime, endTime,
      duration: Math.round(duration),
      distance: Math.round(totalDistance * 100) / 100, 
      route: gpsResult.rows.map(row => ({
        latitude: parseFloat(row.latitude),
        longitude: parseFloat(row.longitude),
        altitude: row.altitude ? parseFloat(row.altitude) : null,
        speed: row.speed ? parseFloat(row.speed) : null,
        timestamp: row.timestamp
      })),
      rfidScans: rfidResult.rows.map(row => ({
        tagId: row.tag_id, latitude: row.latitude ? parseFloat(row.latitude) : null,
        longitude: row.longitude ? parseFloat(row.longitude) : null, timestamp: row.timestamp
      })),
      scanCount: rfidResult.rows.length
    };

    res.json({ success: true, data: tripData });
  } catch (error) {
    console.error('Error fetching current trip:', error);
    res.status(500).json({ error: 'Failed to fetch trip data', message: error.message });
  }
};


// --- HÀM 2: Lấy danh sách chuyến đi (Đã sửa lỗi JOIN) ---
exports.getTripHistory = async (req, res) => {
  try {
    const { vehicleId } = req.params;
    const { startDate, endDate, limit = 10, offset = 0 } = req.query;

    let query = `
      WITH GpsTripPoints AS (
        SELECT 
          timestamp,
          device_id,
          DATE(timestamp) as trip_date
        FROM gps_data
        WHERE device_id = $1
    `;
    
    const params = [vehicleId];
    let paramIndex = 2;

    if (startDate) {
      query += ` AND timestamp >= $${paramIndex}`;
      params.push(startDate);
      paramIndex++;
    }

    if (endDate) {
      query += ` AND timestamp <= $${paramIndex}`;
      params.push(endDate);
      paramIndex++;
    }

    query += `
      ),
      TripSummary AS (
          SELECT 
              MIN(timestamp) as start_time,
              MAX(timestamp) as end_time,
              COUNT(timestamp) as point_count,
              device_id,
              trip_date
          FROM GpsTripPoints
          GROUP BY device_id, trip_date
      ),
      LastRfid AS (
        SELECT DISTINCT ON (device_id, DATE(timestamp))
          rfid.tag_id,
          rfid.device_id,
          DATE(rfid.timestamp) as trip_date
        FROM rfid_data AS rfid
        ORDER BY device_id, DATE(timestamp), rfid.timestamp DESC
      )
      SELECT 
        ts.start_time,
        ts.end_time,
        ts.point_count,
        ts.device_id,
        d.name as driver_name
      FROM TripSummary AS ts
      LEFT JOIN LastRfid AS lr ON ts.device_id = lr.device_id AND ts.trip_date = lr.trip_date
      LEFT JOIN drivers AS d ON lr.tag_id = d.tag_id
      ORDER BY ts.start_time DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;
    
    params.push(parseInt(limit), parseInt(offset));

    const result = await db.query(query, params);

    res.json({ success: true, data: result.rows, pagination: { limit: parseInt(limit), offset: parseInt(offset) } });
  } catch (error) {
    console.error('Error fetching trip history:', error);
    res.status(500).json({ error: 'Failed to fetch trip history', message: error.message });
  }
};
// --- KẾT THÚC HÀM 2 ---


// --- HÀM 3: Lấy chi tiết lộ trình (getTripDetails) ---
exports.getTripDetails = async (req, res) => {
  try {
    const { vehicleId } = req.params;
    const { start_time, end_time } = req.query; // Nhận start_time và end_time

    if (!vehicleId || !start_time || !end_time) {
      return res.status(400).json({
        success: false, 
        error: 'vehicleId, start_time, and end_time are required' 
      });
    }

    // Nối thêm 1ms vào end_time để đảm bảo không bỏ sót điểm cuối
    const adjusted_end_time = new Date(new Date(end_time).getTime() + 1).toISOString();

    const query = `
      SELECT latitude, longitude, altitude, speed, timestamp
      FROM gps_data
      WHERE device_id = $1
      AND timestamp >= $2
      AND timestamp <= $3
      ORDER BY timestamp ASC
    `;
    const params = [vehicleId, start_time, adjusted_end_time];

    const result = await db.query(query, params);
    
    // Tính toán quãng đường (chuyển đổi và tính toán)
    const formattedTrack = result.rows.map(p => ({
      latitude: parseFloat(p.latitude),
      longitude: parseFloat(p.longitude),
      speed: p.speed ? parseFloat(p.speed) : 0,
      timestamp: p.timestamp
    }));
    
    let totalDistance = 0;
    for (let i = 1; i < formattedTrack.length; i++) {
        totalDistance += calculateDistance(formattedTrack[i - 1].latitude, formattedTrack[i - 1].longitude, formattedTrack[i].latitude, formattedTrack[i].longitude);
    }
    
    // Trả về format đúng cho Frontend (RouteHistory.js)
    res.json({
      success: true,
      data: {
        track: formattedTrack,
        count: formattedTrack.length,
        distance: Math.round(totalDistance * 100) / 100 // km
      }
    });
  } catch (error) {
    console.error('Error fetching trip details:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch trip details',
      message: error.message 
    });
  }
};

// --- HÀM PHỤ TRỢ (Để sửa lỗi cú pháp) ---
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth's radius in km
  const toRad = (degrees) => degrees * (Math.PI / 180);
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(degrees) {
  return degrees * (Math.PI / 180);
}
