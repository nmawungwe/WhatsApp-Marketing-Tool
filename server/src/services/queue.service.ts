// server/src/services/queue.service.ts
import { Queue } from "bullmq";
import { redis } from "../lib/redis.js";

export interface MessageJobData {
  campaignId?: string;
  campaignContactId: string;
  phone: string;
  message: string;
  imagePath?: string;
}

const DAILY_CAP_KEY = "whatsapp:daily_count";
const MAX_DAILY_MESSAGES = 200;

export class QueueService {
  private queue: Queue;

  constructor() {
    this.queue = new Queue("whatsapp-messages", { connection: redis });
  }

  async enqueueCampaign(
    campaignId: string,
    messages: Omit<MessageJobData, "campaignId">[],
    imagePath?: string
  ) {
    const jobs = messages.map((msg, index) => ({
      name: "send-message",
      data: {
        ...msg,
        campaignId,
        imagePath,
      } as MessageJobData,
      opts: {
        delay: index * (20000 + Math.random() * 25000),
        attempts: 3,
        backoff: { type: "exponential" as const, delay: 60000 },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    }));

    return this.queue.addBulk(jobs);
  }

  async getDailyMessageCount(): Promise<number> {
    const count = await redis.get(DAILY_CAP_KEY);
    return count ? parseInt(count, 10) : 0;
  }

  async incrementDailyCount(): Promise<number> {
    const count = await redis.incr(DAILY_CAP_KEY);
    if (count === 1) {
      const now = new Date();
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 59, 999);
      const ttl = Math.floor((endOfDay.getTime() - now.getTime()) / 1000);
      await redis.expire(DAILY_CAP_KEY, ttl);
    }
    return count;
  }

  async isUnderDailyCap(): Promise<boolean> {
    const count = await this.getDailyMessageCount();
    return count < MAX_DAILY_MESSAGES;
  }

  async getQueueCounts() {
    return this.queue.getJobCounts("waiting", "active", "completed", "failed", "delayed");
  }

  async pauseQueue() {
    return this.queue.pause();
  }

  async resumeQueue() {
    return this.queue.resume();
  }

  async obliterate() {
    return this.queue.obliterate({ force: true });
  }
}
