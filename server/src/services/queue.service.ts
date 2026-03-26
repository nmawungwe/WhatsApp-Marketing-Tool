// server/src/services/queue.service.ts
import { Queue } from "bullmq";
import { redis } from "../lib/redis.js";
import { config } from "../config.js";

export interface MessageJobData {
  campaignId?: string;
  campaignContactId: string;
  phone: string;
  message: string;
  imagePath?: string;
}

const DAILY_CAP_KEY = "whatsapp:daily_count";
const MIN_MESSAGE_DELAY_MS = 15000;
const MAX_MESSAGE_DELAY_MS = 40000;

function randomDelayMs() {
  return (
    MIN_MESSAGE_DELAY_MS +
    Math.floor(Math.random() * (MAX_MESSAGE_DELAY_MS - MIN_MESSAGE_DELAY_MS + 1))
  );
}

function secondsUntilEndOfDay() {
  const now = new Date();
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);

  return Math.max(1, Math.ceil((endOfDay.getTime() - now.getTime()) / 1000));
}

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
    let cumulativeDelay = 0;

    const jobs = messages.map((msg) => {
      cumulativeDelay += randomDelayMs();

      return {
        name: "send-message",
        data: {
          ...msg,
          campaignId,
          imagePath,
        } as MessageJobData,
        opts: {
          delay: cumulativeDelay,
          attempts: 3,
          backoff: { type: "exponential" as const, delay: 60000 },
          removeOnComplete: 100,
          removeOnFail: 100,
        },
      };
    });

    return this.queue.addBulk(jobs);
  }

  async getDailyMessageCount(): Promise<number> {
    const count = await redis.get(DAILY_CAP_KEY);
    return count ? parseInt(count, 10) : 0;
  }

  async reserveDailyMessageSlot(): Promise<boolean> {
    const result = await redis.eval(
      `
        local key = KEYS[1]
        local limit = tonumber(ARGV[1])
        local ttl = tonumber(ARGV[2])
        local current = tonumber(redis.call("GET", key) or "0")

        if current >= limit then
          return 0
        end

        current = redis.call("INCR", key)

        if current == 1 then
          redis.call("EXPIRE", key, ttl)
        end

        return 1
      `,
      1,
      DAILY_CAP_KEY,
      String(config.DAILY_MESSAGE_CAP),
      String(secondsUntilEndOfDay())
    );

    return result === 1;
  }

  async releaseDailyMessageSlot() {
    await redis.eval(
      `
        local key = KEYS[1]
        local current = tonumber(redis.call("GET", key) or "0")

        if current <= 0 then
          return 0
        end

        return redis.call("DECR", key)
      `,
      1,
      DAILY_CAP_KEY
    );
  }

  async getQueueCounts() {
    return this.queue.getJobCounts("waiting", "active", "completed", "failed", "delayed");
  }

  async removePendingJobsForCampaign(campaignId: string) {
    const jobs = await this.queue.getJobs(["waiting", "delayed", "prioritized"]);
    let removed = 0;

    for (const job of jobs) {
      if (job.data?.campaignId !== campaignId) {
        continue;
      }

      await job.remove();
      removed++;
    }

    return removed;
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
