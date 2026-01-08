// src/config/database.js
const { Pool } = require('pg');
require('dotenv').config();

// Cấu hình kết nối
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

// Hàm query chung
const query = (text, params) => pool.query(text, params);

// Hàm khởi tạo Database (Tạo bảng + Data mẫu)
const initDatabase = async () => {
  const client = await pool.connect();
  try {
    console.log("🛠 Đang khởi tạo cấu trúc Database...");

    // 1. Tạo bảng VEHICLES
    await client.query(`
      CREATE TABLE IF NOT EXISTS vehicles (
        device_id VARCHAR(50) PRIMARY KEY,
        license_plate VARCHAR(20) NOT NULL,
        model VARCHAR(50),
        vehicle_type VARCHAR(50),
        status VARCHAR(20) DEFAULT 'offline',
        safety_score INTEGER DEFAULT 100, -- Cột điểm số cho xe
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Tạo bảng DRIVERS
    await client.query(`
      CREATE TABLE IF NOT EXISTS drivers (
        id SERIAL PRIMARY KEY,
        tag_id VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(100) NOT NULL,
        license_number VARCHAR(50),
        phone_number VARCHAR(20),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. Tạo bảng GPS_DATA (Cấu trúc gốc)
    await client.query(`
      CREATE TABLE IF NOT EXISTS gps_data (
        id SERIAL PRIMARY KEY,
        device_id VARCHAR(50) REFERENCES vehicles(device_id),
        latitude DECIMAL(10, 6) NOT NULL,
        longitude DECIMAL(10, 6) NOT NULL,
        speed DECIMAL(5, 2) DEFAULT 0,
        heading DECIMAL(5, 2) DEFAULT 0,
        altitude DECIMAL(8, 2) DEFAULT 0,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 4. Tạo bảng RFID_DATA
    await client.query(`
      CREATE TABLE IF NOT EXISTS rfid_data (
        id SERIAL PRIMARY KEY,
        device_id VARCHAR(50) REFERENCES vehicles(device_id),
        tag_id VARCHAR(50),
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 👇 QUAN TRỌNG: CẬP NHẬT CẤU TRÚC BẢNG CŨ (MIGRATION) 👇
    // Đoạn này sẽ thêm các cột còn thiếu nếu bảng đã tồn tại từ trước
    try {
      await client.query(`
        ALTER TABLE gps_data 
        ADD COLUMN IF NOT EXISTS src VARCHAR(10) DEFAULT 'gps',
        ADD COLUMN IF NOT EXISTS heading DECIMAL(5, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS accuracy INTEGER DEFAULT 0,
        ADD COLUMN IF NOT EXISTS score INTEGER DEFAULT 100,
        ADD COLUMN IF NOT EXISTS event_type VARCHAR(50);
      `);
      
      // Cập nhật thêm cột safety_score cho bảng vehicles nếu chưa có
      await client.query(`
        ALTER TABLE vehicles 
        ADD COLUMN IF NOT EXISTS safety_score INTEGER DEFAULT 100;
      `);

      console.log("✅ Đã cập nhật cấu trúc bảng (thêm heading, src, score...)");
    } catch (e) {
      console.log("ℹ️ Cấu trúc bảng đã cập nhật hoặc có lỗi nhẹ:", e.message);
    }
    // 👆 KẾT THÚC CẬP NHẬT 👆

    console.log("✅ Database đã sẵn sàng.");
  
    // --- CHÈN DỮ LIỆU GIẢ ĐỂ TEST ---
    const checkData = await client.query('SELECT count(*) FROM vehicles');
    if (parseInt(checkData.rows[0].count) === 0) {
      console.log("📥 Đang chèn dữ liệu mẫu...");

      await client.query(`
        INSERT INTO vehicles (device_id, license_plate, model, vehicle_type) VALUES
        ('XE-01', '29A-123.45', 'Hyundai i10', 'Car'),
        ('XE-02', '30E-999.99', 'Kia Morning', 'Car'),
        ('XE-03', '59G-888.66', 'Isuzu QKR', 'Truck');
      `);

      await client.query(`
        INSERT INTO drivers (tag_id, name, license_number, phone_number) VALUES
        ('TAG-001', 'Nguyễn Văn A', 'B2', '0901234567'),
        ('TAG-002', 'Trần Văn B', 'C', '0912345678');
      `);

      // Thêm dữ liệu GPS có đầy đủ trường mới
      await client.query(`
        INSERT INTO gps_data (device_id, latitude, longitude, speed, heading, src, timestamp) VALUES
        ('XE-01', 21.028511, 105.854444, 30.5, 90, 'gps', NOW()),
        ('XE-02', 10.762622, 106.660172, 0, 0, 'gps', NOW());
      `);
      
      console.log("✅ Đã chèn dữ liệu mẫu thành công!");
    }

  } catch (error) {
    console.error("❌ Lỗi khởi tạo Database:", error);
  } finally {
    client.release();
  }
};

module.exports = {
  query,
  initDatabase,
  pool
};