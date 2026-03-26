// server/tests/queue.test.ts
import { describe, it, expect, afterEach } from "vitest";
import { QueueService } from "../src/services/queue.service.js";

const queueService = new QueueService();

afterEach(async () => {
  await queueService.obliterate();
});

describe("QueueService", () => {
  it("enqueues message jobs for a campaign", async () => {
    const jobs = await queueService.enqueueCampaign("campaign-1", [
      {
        campaignContactId: "cc-1",
        phone: "263771234567",
        message: "Hi John!",
      },
      {
        campaignContactId: "cc-2",
        phone: "263771234568",
        message: "Hi Jane!",
      },
    ]);
    expect(jobs).toHaveLength(2);

    const counts = await queueService.getQueueCounts();
    expect(counts.waiting + counts.delayed).toBe(2);
  });

  it("can get daily message count", async () => {
    const count = await queueService.getDailyMessageCount();
    expect(typeof count).toBe("number");
  });

  it("removes pending jobs for a paused campaign", async () => {
    await queueService.enqueueCampaign("campaign-1", [
      {
        campaignContactId: "cc-1",
        phone: "263771234567",
        message: "Hi John!",
      },
      {
        campaignContactId: "cc-2",
        phone: "263771234568",
        message: "Hi Jane!",
      },
    ]);

    await queueService.enqueueCampaign("campaign-2", [
      {
        campaignContactId: "cc-3",
        phone: "263771234569",
        message: "Hi Mary!",
      },
    ]);

    const removed = await queueService.removePendingJobsForCampaign("campaign-1");
    const counts = await queueService.getQueueCounts();

    expect(removed).toBe(2);
    expect(counts.waiting + counts.delayed).toBe(1);
  });
});
