const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

// rooms: { roomId: [socketId1, socketId2] }
const rooms = {};

app.get("/", (req, res) => res.send("VideoCall signaling server running"));

io.on("connection", (socket) => {
  console.log("connected:", socket.id);

  // Join a room
  socket.on("join-room", (roomId) => {
    if (!rooms[roomId]) rooms[roomId] = [];

    if (rooms[roomId].length >= 2) {
      socket.emit("room-full");
      return;
    }

    rooms[roomId].push(socket.id);
    socket.join(roomId);
    socket.data.roomId = roomId;

    const others = rooms[roomId].filter((id) => id !== socket.id);
    socket.emit("joined", { roomId, others });

    // Tell existing user someone joined
    others.forEach((id) => {
      io.to(id).emit("user-joined", socket.id);
    });

    console.log(`Room ${roomId}: ${rooms[roomId].length} users`);
  });

  // WebRTC signaling
  socket.on("offer", ({ to, offer }) => {
    io.to(to).emit("offer", { from: socket.id, offer });
  });

  socket.on("answer", ({ to, answer }) => {
    io.to(to).emit("answer", { from: socket.id, answer });
  });

  socket.on("ice-candidate", ({ to, candidate }) => {
    io.to(to).emit("ice-candidate", { from: socket.id, candidate });
  });

  // Chat message
  socket.on("chat-message", ({ roomId, message }) => {
    socket.to(roomId).emit("chat-message", { message, from: "them" });
  });

  // Disconnect
  socket.on("disconnect", () => {
    const roomId = socket.data.roomId;
    if (roomId && rooms[roomId]) {
      rooms[roomId] = rooms[roomId].filter((id) => id !== socket.id);
      socket.to(roomId).emit("user-left");
      if (rooms[roomId].length === 0) delete rooms[roomId];
    }
    console.log("disconnected:", socket.id);
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`Signaling server on port ${PORT}`));
