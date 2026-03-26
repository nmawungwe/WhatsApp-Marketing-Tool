// server/src/socket.ts
import { Server as HttpServer } from "http";
import { Server as SocketServer } from "socket.io";
import { createClient } from "redis";

export function setupSocket(httpServer: HttpServer) {
  const io = new SocketServer(httpServer, {
    cors: {
      origin: "http://localhost:5173",
      methods: ["GET", "POST"],
    },
  });

  const subscriber = createClient({
    url: process.env.REDIS_URL || "redis://localhost:6379",
  });

  subscriber.connect().then(() => {
    subscriber.subscribe("whatsapp-events", (message) => {
      const { event, data } = JSON.parse(message);
      io.emit(event, data);
    });
  });

  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    socket.on("disconnect", () => {
      console.log("Client disconnected:", socket.id);
    });
  });

  return io;
}
