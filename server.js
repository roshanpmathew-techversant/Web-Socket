// server.js
require("dotenv").config();
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");
const { createClient } = require("redis");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

// Serve the public folder
app.use(express.static("public"));

(async () => {
  // --- Redis Adapter Setup ---
  const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
  const pubClient = createClient({ url: redisUrl });
  const subClient = pubClient.duplicate();

  await Promise.all([pubClient.connect(), subClient.connect()]);
  io.adapter(createAdapter(pubClient, subClient));

  console.log(`[${process.env.INSTANCE}] Connected to Redis at ${redisUrl}`);

  // --- Socket.IO Event Handlers ---
  io.on("connection", (socket) => {
    console.log(`[${process.env.INSTANCE}] Client connected: ${socket.id}`);

    // When a client joins a room
    socket.on("join", (room) => {
      socket.join(room);
      socket.emit("joined", room);
      console.log(`[${process.env.INSTANCE}] ${socket.id} joined room ${room}`);
    });

    // When a client sends a message
    socket.on("message", ({ room, text }) => {
      const payload = {
        text,
        room,
        from: socket.id,
        instance: process.env.INSTANCE || "node",
        at: new Date().toISOString(),
      };

      if (room) io.to(room).emit("message", payload);
      else io.emit("message", payload);

      console.log(
        `[${process.env.INSTANCE}] ${socket.id} → ${room || "all"}: ${text}`
      );
    });

    socket.on("disconnect", (reason) => {
      console.log(
        `[${process.env.INSTANCE}] ${socket.id} disconnected (${reason})`
      );
    });
  });

  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => {
    console.log(
      `[${process.env.INSTANCE}] Listening on http://localhost:${PORT}`
    );
  });
})();
