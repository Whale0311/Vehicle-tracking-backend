// src/ai/driverScoring.js

// Bộ nhớ tạm (In-memory) để lưu trạng thái trước đó của từng xe
// Dùng để tính gia tốc: a = (v2 - v1) / t
const vehicleState = {}; 

const analyzeDrivingBehavior = (deviceId, currentSpeed, timestamp) => {
    // 1. Khởi tạo nếu là gói tin đầu tiên của xe
    if (!vehicleState[deviceId]) {
        vehicleState[deviceId] = {
            lastSpeed: currentSpeed,
            lastTime: timestamp,
            score: 100 // Điểm khởi đầu
        };
        // Lần đầu chưa tính toán được, trả về mặc định
        return { score: 100, event: null };
    }

    const state = vehicleState[deviceId];
    
    // Tính khoảng thời gian giữa 2 gói tin (đơn vị: giây)
    const timeDiff = (timestamp - state.lastTime) / 1000;
    
    // Nếu gói tin quá gần nhau (< 0.5s) hoặc quá xa (> 5 phút), bỏ qua tính toán để tránh sai số
    if (timeDiff < 0.5 || timeDiff > 300) {
        state.lastSpeed = currentSpeed;
        state.lastTime = timestamp;
        return { score: state.score, event: null };
    }

    // 2. Tính gia tốc (m/s^2)
    // Đổi km/h -> m/s bằng cách chia 3.6
    const speedDiffMs = (currentSpeed - state.lastSpeed) / 3.6;
    const acceleration = speedDiffMs / timeDiff;

    let event = null;

    // 3. Logic chấm điểm (Rule-based AI)
    
    // Phanh gấp (Gia tốc âm lớn)
    if (acceleration < -3.5) {
        state.score -= 5;
        event = "HARD_BRAKE";
        console.log(`⚠️ [${deviceId}] PHANH GẤP: ${acceleration.toFixed(2)} m/s²`);
    }
    // Tăng tốc đột ngột (Gia tốc dương lớn)
    else if (acceleration > 3.0) {
        state.score -= 3;
        event = "HARSH_ACCEL";
        console.log(`⚠️ [${deviceId}] DỒ GA: ${acceleration.toFixed(2)} m/s²`);
    }
    // Chạy quá tốc độ (Ví dụ: > 80km/h)
    else if (currentSpeed > 80) {
        state.score -= 1;
        event = "OVERSPEED";
    }

    // Giới hạn điểm 0 - 100
    if (state.score < 0) state.score = 0;
    if (state.score > 100) state.score = 100;

    // Cập nhật trạng thái
    state.lastSpeed = currentSpeed;
    state.lastTime = timestamp;

    return {
        score: state.score,
        event: event,
        acceleration: acceleration
    };
};

module.exports = { analyzeDrivingBehavior };