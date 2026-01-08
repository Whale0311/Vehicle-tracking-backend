const mqtt = require('mqtt');
const db = require('../config/database');
const { analyzeDrivingBehavior } = require('../ai/driverScoring');

// Cấu hình Broker
const BROKER_HOST = '18.142.240.186';
const BROKER_PORT = '4001';

const MQTT_USER = 'user';
const MQTT_PASS = 'user';

const MQTT_URL = `mqtt://${BROKER_HOST}:${BROKER_PORT}`;

const TOPIC_GPS = 'vn_tracker/+/gps';   
const TOPIC_RFID = 'vn_tracker/+/rfid'; 

const connectMQTT = (io) => {
    console.log(`🔌 Connecting to MQTT Broker at ${BROKER_HOST}:${BROKER_PORT}...`);
    
    const client = mqtt.connect(MQTT_URL, {
        clientId: 'Backend_Worker_' + Math.random().toString(16).substr(2, 8),
        clean: true,
        connectTimeout: 4000,
        reconnectPeriod: 1000,
        username: MQTT_USER,
        password: MQTT_PASS
    });

    client.on('connect', () => {
        console.log('✅ MQTT Connected Successfully!');
        client.subscribe([TOPIC_GPS, TOPIC_RFID], (err) => {
            if (!err) {
                console.log(`📡 Listening for data on: ${TOPIC_GPS} & ${TOPIC_RFID}`);
            } else {
                console.error('❌ Subscribe failed:', err);
            }
        });
    });

    client.on('message', async (topic, message) => {
        try {
            const msgString = message.toString();
            const payload = JSON.parse(msgString);
            
            if (topic.includes('/gps')) {
                await handleGpsMessage(payload, io); 
            } 
            else if (topic.includes('/rfid')) {
                await handleRfidMessage(payload, io); 
            }

        } catch (error) {
            console.error(`❌ Error processing MQTT message [${topic}]:`, error.message);
        }
    });

    client.on('error', (err) => {
        console.error('❌ MQTT Connection Error:', err.message);
    });
};

/**
 * Xử lý tin nhắn GPS
 */
async function handleGpsMessage(data, io) { 
    // Mapping dữ liệu cho khớp
    const device_id = data.device_id;
    const latitude = data.latitude || data.lat;
    const longitude = data.longitude || data.lng;
    const speed = parseFloat(data.speed) || 0;
    const heading = parseFloat(data.heading) || 0;
    const src = data.src || 'gps';
    const accuracy = parseInt(data.accuracy) || 0;

    // Kiểm tra dữ liệu rác trước khi lưu
    if (!latitude || !longitude) {
        console.warn(`⚠️ [Drop] Bỏ qua gói tin thiếu tọa độ từ ${device_id}`);
        return;
    }

    // 1. Chạy AI Scoring
    const now = Date.now();
    const analysis = analyzeDrivingBehavior(device_id, speed, now);

    // 2. Lưu vào Database
    const insertQuery = `
        INSERT INTO gps_data 
        (device_id, latitude, longitude, speed, heading, src, accuracy, score, event_type, timestamp)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
    `;

    const values = [
        device_id, 
        latitude, 
        longitude, 
        speed,
        heading,
        src,
        accuracy,
        analysis.score,
        analysis.event
    ];

    await db.query(insertQuery, values);
    
    // Log chi tiết để debug trên server
    console.log(`📍 [Recv] ${device_id} | Src: ${src} | Speed: ${speed} | Lat: ${latitude} | Lng: ${longitude}`);
    
    if (analysis.event) {
        console.log(`⚠️ [Alert] ${device_id}: ${analysis.event} | Score: ${analysis.score}`);
    }

    // 3. Gửi Socket IO
    if (io) {
        io.emit('new_gps_data', {
            device_id,
            latitude,
            longitude,
            speed,
            heading,
            score: analysis.score,
            event: analysis.event,
            src
        });
    }
}

async function handleRfidMessage(data, io) {
    const { device_id, tag_id, src } = data;
    const latitude = data.latitude || data.lat || null;
    const longitude = data.longitude || data.lng || null;

    console.log(`\n💳 RFID DETECTED: [${device_id}] Tag: ${tag_id}`);

    const insertQuery = `
        INSERT INTO rfid_data 
        (device_id, tag_id, timestamp)
        VALUES ($1, $2, NOW())
    `;
    await db.query(insertQuery, [device_id, tag_id]);

    if (latitude && longitude) {
        await db.query(`
            INSERT INTO gps_data (device_id, latitude, longitude, src, timestamp)
            VALUES ($1, $2, $3, $4, NOW())
        `, [device_id, latitude, longitude, src || 'rfid']);
    }

    if (io) {
        io.emit('rfid_update', { device_id, tag_id });
    }
}

module.exports = { connectMQTT };