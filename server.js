// server.js
/**
 * Changes:
 * - Added ACK flow: listens to 'ack' from ground and sends 'ack' event to target astronaut
 * - Added simple token check middleware for POST /sos (demo-level security)
 * - Cleaned up logs and added comments for clarity
 * - Kept existing REST and socket.io SOS handling intact
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// PORT
const PORT = process.env.PORT || 3000;

// Public folder to serve web pages & assets
const PUBLIC = path.join(__dirname, 'public');
app.use(express.static(PUBLIC));
app.use(express.json({ limit: '10mb' }));

// (Optional) Create uploads folder if needed for saving audio (not used here but ready)
const UPLOADS = path.join(PUBLIC, 'uploads');
if (!fs.existsSync(UPLOADS)) {
  fs.mkdirSync(UPLOADS, { recursive: true });
}

// Simple demo token check middleware for POST /sos
const DEMO_TOKEN = 'astrosos-secret-token';
app.use('/sos', (req, res, next) => {
  const token = req.headers['x-auth-token'];
  if (token !== DEMO_TOKEN) {
    return res.status(401).send('Unauthorized: Invalid token');
  }
  next();
});

// REST endpoint for SOS (works even if WebSocket not available)
app.post('/sos', (req, res) => {
  const data = req.body;
  if (!data) return res.status(400).send('No data received');

  console.log('📩 SOS via POST from:', data.astronautId);
  io.emit('sos', data); // broadcast to all ground clients
  res.status(200).send('SOS received');
});

// Store connected clients by astronautId for targeted ACKs
const astronauts = new Map();

io.on('connection', (socket) => {
  console.log('✅ Client connected:', socket.id);

  // Astronaut should send 'register' event with their ID to identify themselves
  socket.on('register', (astronautId) => {
    astronauts.set(astronautId, socket.id);
    console.log(`🛰️ Registered astronaut: ${astronautId} with socket ${socket.id}`);
  });

  socket.on('sos', (data) => {
    console.log('🚨 SOS received from:', data.astronautId);
    io.emit('sos', data); // broadcast SOS to all ground clients
  });

  // ACK from ground control - send ack to specific astronaut socket
  socket.on('ack', (astronautId) => {
    const targetSocketId = astronauts.get(astronautId);
    if (targetSocketId) {
      io.to(targetSocketId).emit('ack', { message: `Ground acknowledged your SOS` });
      console.log(`✅ ACK sent to astronaut: ${astronautId}`);
    } else {
      console.log(`❌ ACK failed: astronaut ${astronautId} not connected`);
    }
  });

  socket.on('disconnect', () => {
    // Remove socket from astronauts map if present
    for (const [astroId, sockId] of astronauts.entries()) {
      if (sockId === socket.id) {
        astronauts.delete(astroId);
        console.log(`❌ Astronaut disconnected: ${astroId}`);
        break;
      }
    }
    console.log('❌ Client disconnected:', socket.id);
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
