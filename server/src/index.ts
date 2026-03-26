import express from "express";
import cors from "cors";
import { createServer } from "http";
import contactsRouter from "./routes/contacts.js";
import campaignsRouter from "./routes/campaigns.js";

const app = express();
const httpServer = createServer(app);

app.use(cors());
app.use(express.json());
app.use("/api/contacts", contactsRouter);
app.use("/api/campaigns", campaignsRouter);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`API server running on port ${PORT}`);
});
