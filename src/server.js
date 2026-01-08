// src/server.js
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const http = require('http'); 
const { Server } = require("socket.io"); 

// --- IMPORT CÁC MODULE MỚI ---
const { initDatabase } = require('./config/database');
const { connectMQTT } = require('./services/mqttService');
// -----------------------------

const app = express();

// Tạo server HTTP và Socket.IO
const server = http.createServer(app); 
const io = new Server(server, {
  cors: {
    origin: process.env.ALLOWED_ORIGINS || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Truyền đối tượng io vào app để Controllers (REST API) có thể sử dụng
app.set('socketio', io); 

const PORT = process.env.PORT || 1500;

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS || 'http://localhost:3000', 
  methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
  credentials: true,
})); 

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('combined'));

// Routes Imports
const gpsRoutes = require('./routes/gpsRoutes');
const rfidRoutes = require('./routes/rfidRoutes');
const vehicleRoutes = require('./routes/vehicleRoutes');
const tripRoutes = require('./routes/tripRoutes');
// Routes Definitions
app.use('/api/gps', gpsRoutes);
app.use('/api/rfid', rfidRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/trips', tripRoutes); 

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Socket.IO Connection Handler
io.on('connection', (socket) => {
  console.log(`✅ [Socket.IO] User connected: ${socket.id}`);

  // Client (Frontend) có thể join vào room riêng của từng xe nếu muốn
  socket.on('join_vehicle', (deviceId) => {
    socket.join(deviceId);
    console.log(`Socket ${socket.id} joined channel: ${deviceId}`);
  });

  socket.on('disconnect', () => {
    console.log(`❌ [Socket.IO] User disconnected: ${socket.id}`);
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// --- KHỞI ĐỘNG SERVER ---
server.listen(PORT, async () => {
  console.log(`\n🚀 Server is starting on port ${PORT}...`);
  console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);

  try {
    // 1. Khởi tạo Database (Tạo bảng nếu chưa có)
    await initDatabase();

    // 2. Kết nối MQTT và truyền Socket.IO vào để bắn realtime
    connectMQTT(io); 
    
  } catch (error) {
    console.error("💥 Critical Error during startup:", error);
    // Không process.exit(1) để server web vẫn chạy dù DB lỗi (tuỳ chọn)
  }
});

module.exports = app;