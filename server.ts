import express from "express";
import path from "path";
import http from "http";
import { Server as SocketIOServer } from "socket.io";
import { createServer as createViteServer } from "vite";

const PORT = 3000;

interface Participant {
  socketId: string;
  username: string;
  publicKey: string; // Ephemeral X25519 public key
}

interface Room {
  id: string;
  participants: Map<string, Participant>;
  destructionTimer: NodeJS.Timeout | null;
  createdAt: number;
}

const rooms = new Map<string, Room>();

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  
  // Custom in-memory rate limiter
  const ipLimits = new Map<string, { count: number; resetTime: number }>();
  const RATE_LIMIT_WINDOW_MS = 60000; // 1 minute
  const RATE_LIMIT_MAX_REQUESTS = 100; // Max 100 requests per minute

  function rateLimiter(req: express.Request, res: express.Response, next: express.NextFunction) {
    const ip = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const limit = ipLimits.get(ip);

    if (!limit || now > limit.resetTime) {
      ipLimits.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
      return next();
    }

    limit.count++;
    if (limit.count > RATE_LIMIT_MAX_REQUESTS) {
      return res.status(429).json({ error: "Too many requests. Please try again later." });
    }

    next();
  }

  app.use(express.json());
  app.use(rateLimiter);

  // Security Headers Middleware
  app.use((req, res, next) => {
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    
    // Custom Content Security Policy supporting Google Fonts and the AI Studio preview frames
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; " +
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'; " +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "font-src 'self' https://fonts.gstatic.com data:; " +
      "img-src 'self' data: blob:; " +
      "connect-src 'self' wss: ws: https:; " +
      "frame-ancestors 'self' https://*.google.com https://*.aistudio.google.com https://*.aistudio.google;"
    );
    next();
  });

  // Socket.IO configuration
  const io = new SocketIOServer(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  // REST API Endpoints
  app.get("/api/health", (req, res) => {
    res.json({
      status: "healthy",
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      timestamp: Date.now()
    });
  });

  // Securely check if a room exists without exposing any details
  app.get("/api/room/:id/check", (req, res) => {
    const roomId = req.params.id;
    if (!roomId || typeof roomId !== "string" || roomId.length > 64) {
      return res.status(400).json({ error: "Invalid Room ID" });
    }
    const room = rooms.get(roomId);
    res.json({
      exists: !!room,
      participantCount: room ? room.participants.size : 0,
      isCountingDown: room ? !!room.destructionTimer : false
    });
  });

  // Socket.IO Real-time Channels
  io.on("connection", (socket) => {
    let currentRoomId: string | null = null;
    let currentParticipantId: string | null = null;

    socket.on("join-room", ({ roomId, username, publicKey, participantId }) => {
      // Input Validation
      if (!roomId || typeof roomId !== "string" || roomId.length > 64) return;
      if (!username || typeof username !== "string" || username.length > 32) return;
      if (!publicKey || typeof publicKey !== "string" || publicKey.length > 500) return;
      if (!participantId || typeof participantId !== "string" || participantId.length > 64) return;

      socket.join(roomId);
      currentRoomId = roomId;
      currentParticipantId = participantId;

      let room = rooms.get(roomId);
      if (!room) {
        room = {
          id: roomId,
          participants: new Map(),
          destructionTimer: null,
          createdAt: Date.now()
        };
        rooms.set(roomId, room);
        console.log(`[ROOM CREATED] Room ${roomId}`);
      }

      // If a destruction timer is running, cancel it
      if (room.destructionTimer) {
        clearTimeout(room.destructionTimer);
        room.destructionTimer = null;
        io.to(roomId).emit("destruction-cancelled");
        console.log(`[DESTRUCTION CANCELLED] Timer aborted for Room ${roomId}`);
      }

      // Store participant
      room.participants.set(participantId, {
        socketId: socket.id,
        username,
        publicKey
      });

      // Synchronize current participants
      const participantList = Array.from(room.participants.entries()).map(([id, p]) => ({
        participantId: id,
        username: p.username,
        publicKey: p.publicKey
      }));

      io.to(roomId).emit("room-sync", {
        roomId,
        participants: participantList,
        createdAt: room.createdAt
      });

      // Broadcast join event
      socket.to(roomId).emit("user-joined", {
        participantId,
        username,
        publicKey
      });

      console.log(`[USER JOINED] ${username} (${participantId}) joined Room ${roomId}`);
    });

    socket.on("send-message", (encryptedPayload) => {
      if (!currentRoomId) return;
      // Validate structural safety
      if (!encryptedPayload || typeof encryptedPayload !== "object") return;
      
      // Broadcast E2E Encrypted Payload to all other room members
      socket.to(currentRoomId).emit("receive-message", encryptedPayload);
    });

    socket.on("typing", ({ typing, username }) => {
      if (!currentRoomId || !currentParticipantId) return;
      socket.to(currentRoomId).emit("typing-state", {
        participantId: currentParticipantId,
        username,
        typing
      });
    });

    socket.on("disconnect", () => {
      if (!currentRoomId || !currentParticipantId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;

      // Remove participant
      room.participants.delete(currentParticipantId);
      console.log(`[USER LEFT] ${currentParticipantId} left Room ${currentRoomId}`);

      // Synchronize updated participant list
      const participantList = Array.from(room.participants.entries()).map(([id, p]) => ({
        participantId: id,
        username: p.username,
        publicKey: p.publicKey
      }));

      io.to(currentRoomId).emit("room-sync", {
        roomId: currentRoomId,
        participants: participantList,
        createdAt: room.createdAt
      });

      io.to(currentRoomId).emit("user-left", {
        participantId: currentParticipantId
      });

      // Start 5-minute countdown if room becomes empty
      if (room.participants.size === 0) {
        console.log(`[ROOM EMPTY] Room ${currentRoomId} is empty. Starting 5-minute destruction countdown.`);
        
        const DESTRUCTION_DELAY_MS = 5 * 60 * 1000; // 5 minutes
        const destructionTime = Date.now() + DESTRUCTION_DELAY_MS;

        io.to(currentRoomId).emit("destruction-countdown-started", { destructionTime });

        room.destructionTimer = setTimeout(() => {
          const checkRoomState = rooms.get(currentRoomId!);
          if (checkRoomState && checkRoomState.participants.size === 0) {
            rooms.delete(currentRoomId!);
            console.log(`[ROOM PURGED] Room ${currentRoomId} has been successfully deleted from memory.`);
          }
        }, DESTRUCTION_DELAY_MS);
      }
    });
  });

  // Vite Integration for Asset Serving
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // SPA Fallback
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[GHOST SERVER] Protocol operational on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("[FATAL START ERROR]", err);
});
