const db = require('../config/database');

// 1. Get vehicle information (Chi tiết 1 xe)
exports.getVehicle = async (req, res) => {
  try {
    const { vehicleId } = req.params;

    // BƯỚC 1: Kiểm tra xe có trong danh sách đăng ký không (Bảng vehicles)
    const vehicleInfoResult = await db.query(
      `SELECT * FROM vehicles WHERE device_id = $1`,
      [vehicleId]
    );

    // Nếu không tìm thấy biển số xe -> Báo lỗi 404 thật
    if (vehicleInfoResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Vehicle ID not found in database'
      });
    }

    // BƯỚC 2: Tìm dữ liệu GPS và RFID (Nếu có)
    const gpsResult = await db.query(
      `SELECT * FROM gps_data 
       WHERE device_id = $1 
       ORDER BY timestamp DESC 
       LIMIT 1`,
      [vehicleId]
    );

    const rfidResult = await db.query(
      `SELECT 
          rfid.*, 
          dr.name AS driver_name, 
          dr.license_number, 
          dr.phone_number
       FROM rfid_data AS rfid
       LEFT JOIN drivers AS dr ON rfid.tag_id = dr.tag_id
       WHERE rfid.device_id = $1 
       ORDER BY rfid.timestamp DESC 
       LIMIT 1`,
      [vehicleId]
    );

    // BƯỚC 3: Tổng hợp dữ liệu (Chấp nhận null nếu chưa có GPS)
    const vehicleData = {
      id: vehicleId,
      name: vehicleInfoResult.rows[0].license_plate || vehicleId,
      license_plate: vehicleInfoResult.rows[0].license_plate || 'N/A',
      model: vehicleInfoResult.rows[0].model || 'N/A',
      vehicle_type: vehicleInfoResult.rows[0].vehicle_type || 'N/A',
      
      // Status: Chỉ active khi có dữ liệu GPS
      status: gpsResult.rows.length > 0 ? 'active' : 'offline',
      lastUpdate: gpsResult.rows[0]?.timestamp || vehicleInfoResult.rows[0].created_at,
      
      // Location: Trả về null thay vì lỗi nếu xe chưa chạy
      location: gpsResult.rows[0] ? {
        latitude: parseFloat(gpsResult.rows[0].latitude),
        longitude: parseFloat(gpsResult.rows[0].longitude),
        altitude: gpsResult.rows[0].altitude ? parseFloat(gpsResult.rows[0].altitude) : 0,
        speed: gpsResult.rows[0].speed ? parseFloat(gpsResult.rows[0].speed) : 0
      } : null,
      
      // Driver: Trả về null nếu chưa ai quẹt thẻ
      currentDriver: rfidResult.rows[0] ? {
        tag_id: rfidResult.rows[0].tag_id,
        name: rfidResult.rows[0].driver_name, 
        license_number: rfidResult.rows[0].license_number,
        phone_number: rfidResult.rows[0].phone_number
      } : null,
      lastRfidScan: rfidResult.rows[0] || null
    };

    res.json({ success: true, data: vehicleData });

  } catch (error) {
    console.error('Error fetching vehicle:', error);
    res.status(500).json({ error: error.message });
  }
};

// 2. Get vehicle location (Chỉ lấy vị trí)
exports.getVehicleLocation = async (req, res) => {
  try {
    const { vehicleId } = req.params;

    const result = await db.query(
      `SELECT latitude, longitude, altitude, speed, timestamp 
       FROM gps_data 
       WHERE device_id = $1 
       ORDER BY timestamp DESC 
       LIMIT 1`,
      [vehicleId]
    );

    if (result.rows.length === 0) {
      // Với API location riêng biệt, trả về 404 là đúng nếu chưa có vị trí
      // Frontend sẽ catch lỗi này và hiển thị "Chưa có tín hiệu"
      return res.status(404).json({
        error: 'No location data found for this vehicle'
      });
    }

    res.json({
      success: true,
      data: {
        latitude: parseFloat(result.rows[0].latitude),
        longitude: parseFloat(result.rows[0].longitude),
        altitude: result.rows[0].altitude ? parseFloat(result.rows[0].altitude) : 0,
        speed: result.rows[0].speed ? parseFloat(result.rows[0].speed) : 0,
        timestamp: result.rows[0].timestamp
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 3. Get all vehicles (Danh sách xe)
exports.getAllVehicles = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        v.device_id,
        v.license_plate,
        v.model,
        v.vehicle_type,
        gps.latitude,
        gps.longitude,
        gps.speed,
        gps.timestamp
      FROM vehicles AS v
      LEFT JOIN (
        SELECT DISTINCT ON (device_id) *
        FROM gps_data
        ORDER BY device_id, timestamp DESC
      ) AS gps ON v.device_id = gps.device_id
      ORDER BY v.license_plate ASC
    `);

    const vehicles = result.rows.map(row => ({
      id: row.device_id,
      name: row.license_plate || row.device_id,
      licensePlate: row.license_plate || 'N/A', 
      model: row.model || 'N/A',
      type: row.vehicle_type || 'N/A',
      status: row.timestamp ? 'active' : 'offline',
      location: row.latitude ? {
        latitude: parseFloat(row.latitude),
        longitude: parseFloat(row.longitude),
        speed: row.speed ? parseFloat(row.speed) : 0
      } : null,
      lastUpdate: row.timestamp
    }));

    res.json({
      success: true,
      data: vehicles,
      count: vehicles.length
    });
  } catch (error) {
    console.error('Error fetching vehicles:', error);
    res.status(500).json({ error: error.message });
  }
};