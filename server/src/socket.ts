// server/src/socket.ts
import { Server as HttpServer } from "http";
import { Server as SocketServer } from "socket.io";
import { createClient } from "redis";
import { config } from "./config.js";

export function setupSocket(httpServer: HttpServer) {
  const io = new SocketServer(httpServer, {
    cors: {
      origin: config.allowedOrigins,
      methods: ["GET", "POST"],
    },
  });

  const subscriber = createClient({
    url: config.REDIS_URL,
  });

  subscriber.on("error", (error) => {
    console.error("Redis subscriber error:", error);
  });

  void subscriber
    .connect()
    .then(() =>
      subscriber.subscribe("whatsapp-events", (message) => {
        try {
          const { event, data } = JSON.parse(message);
          io.emit(event, data);
        } catch (error) {
          console.error("Invalid websocket event payload:", error);
        }
      })
    )
    .catch((error) => {
      console.error("Failed to connect Redis subscriber:", error);
    });

  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    socket.on("disconnect", () => {
      console.log("Client disconnected:", socket.id);
    });
  });

  return io;
}
