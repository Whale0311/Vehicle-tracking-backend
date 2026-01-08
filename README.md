# 📍 GPS Vehicle Tracker Backend

Đây là hệ thống Backend (Server) cho dự án theo dõi phương tiện giao thông, xử lý dữ liệu GPS thời gian thực và đánh giá hành vi lái xe. Hệ thống được xây dựng trên nền tảng **Node.js** và cơ sở dữ liệu **PostgreSQL**.

## 🚀 Tính năng chính

* **Quản lý xe (Vehicles):** CRUD thông tin xe.
* **Định vị (GPS Tracking):** Nhận và lưu trữ tọa độ GPS thời gian thực.
* **Định danh tài xế (RFID):** Xác thực tài xế qua thẻ từ.
* **Quản lý chuyến đi (Trips):** Theo dõi lịch trình di chuyển.
* **Đánh giá tài xế (Driver Scoring):** Phân tích tốc độ và hành vi lái xe để chấm điểm an toàn (`src/speed/driverScoring.js`).
* **IoT Integration:** Kết nối với thiết bị phần cứng qua giao thức MQTT (`src/services/mqttService.js`).

## 🛠️ Công nghệ sử dụng

* **Runtime:** Node.js
* **Framework:** Express.js (Dự kiến)
* **Database:** PostgreSQL
* **IoT/Real-time:** MQTT Protocol

## 📂 Cấu trúc dự án

```bash
src/
├── config/         # Cấu hình hệ thống (Database, Environment)
├── controllers/    # Xử lý logic nghiệp vụ (GPS, RFID, Trip, Vehicle)
├── routes/         # Định nghĩa các API Endpoint
├── services/       # Các dịch vụ bên thứ 3 (MQTT, Email...)
├── speed/          # Logic thuật toán chấm điểm lái xe
├── scripts/        # Các script chạy một lần (Khởi tạo DB)
└── server.js       # Entry point của ứng dụng
