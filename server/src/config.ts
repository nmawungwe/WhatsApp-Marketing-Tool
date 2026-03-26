import path from "path";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  FRONTEND_ORIGIN: z.string().default("http://localhost:5173"),
  FRONTEND_ORIGINS: z.string().optional(),
  DAILY_MESSAGE_CAP: z.coerce.number().int().positive().default(200),
});

const parsedEnv = envSchema.parse(process.env);

const configuredOrigins = parsedEnv.FRONTEND_ORIGINS
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const config = {
  ...parsedEnv,
  allowedOrigins: Array.from(
    new Set(configuredOrigins ?? [parsedEnv.FRONTEND_ORIGIN, "http://localhost:8080"])
  ),
  uploadDir: path.join(process.cwd(), "uploads"),
};
