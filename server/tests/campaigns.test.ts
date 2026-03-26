import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { CampaignService } from "../src/services/campaign.service.js";
import { ContactService } from "../src/services/contact.service.js";

const campaignService = new CampaignService();
const contactService = new ContactService();

beforeEach(async () => {
  await prisma.campaignContact.deleteMany();
  await prisma.campaign.deleteMany();
  await prisma.contact.deleteMany();
});

describe("CampaignService", () => {
  describe("create", () => {
    it("creates a campaign with contacts", async () => {
      await contactService.importFromCsv([
        { name: "John", phone: "263771234567" },
        { name: "Jane", phone: "263771234568" },
      ]);
      const contacts = await contactService.getAll();
      const contactIds = contacts.map((c) => c.id);

      const campaign = await campaignService.create({
        name: "Test Campaign",
        messageTemplate: "Hi {{name}}, check out our sale!",
        contactIds,
      });

      expect(campaign.name).toBe("Test Campaign");
      expect(campaign.totalContacts).toBe(2);
      expect(campaign.status).toBe("draft");
      expect(campaign.campaignContacts).toHaveLength(2);
      expect(campaign.campaignContacts[0].deliveryStatus).toBe("queued");
    });

    it("rejects campaigns with unknown contact ids", async () => {
      await expect(
        campaignService.create({
          name: "Broken Campaign",
          messageTemplate: "Hi {{name}}",
          contactIds: ["missing-contact-id"],
        })
      ).rejects.toThrow("One or more selected contacts no longer exist");
    });
  });

  describe("getAll", () => {
    it("returns all campaigns ordered by creation date", async () => {
      await campaignService.create({
        name: "First",
        messageTemplate: "Hello {{name}}",
        contactIds: [],
      });
      await campaignService.create({
        name: "Second",
        messageTemplate: "Hi {{name}}",
        contactIds: [],
      });

      const campaigns = await campaignService.getAll();
      expect(campaigns).toHaveLength(2);
      expect(campaigns[0].name).toBe("Second");
    });
  });

  describe("getById", () => {
    it("returns campaign with contact details", async () => {
      await contactService.importFromCsv([
        { name: "John", phone: "263771234567" },
      ]);
      const contacts = await contactService.getAll();

      const created = await campaignService.create({
        name: "Test",
        messageTemplate: "Hi {{name}}",
        contactIds: contacts.map((c) => c.id),
      });

      const campaign = await campaignService.getById(created.id);
      expect(campaign).not.toBeNull();
      expect(campaign!.campaignContacts[0].contact.name).toBe("John");
    });
  });

  describe("updateStatus", () => {
    it("updates campaign status", async () => {
      const campaign = await campaignService.create({
        name: "Test",
        messageTemplate: "Hi",
        contactIds: [],
      });

      await campaignService.updateStatus(campaign.id, "sending");
      const updated = await campaignService.getById(campaign.id);
      expect(updated!.status).toBe("sending");
    });
  });

  describe("personalizeMessage", () => {
    it("replaces {{name}} with contact name", () => {
      const result = campaignService.personalizeMessage(
        "Hi {{name}}, check this out!",
        "John"
      );
      expect(result).toBe("Hi John, check this out!");
    });

    it("handles missing name gracefully", () => {
      const result = campaignService.personalizeMessage(
        "Hi {{name}}, check this out!",
        ""
      );
      expect(result).toBe("Hi , check this out!");
    });
  });

  describe("syncCompletionStatus", () => {
    it("marks the campaign completed when no queued recipients remain", async () => {
      await contactService.importFromCsv([
        { name: "John", phone: "263771234567" },
      ]);
      const contacts = await contactService.getAll();
      const campaign = await campaignService.create({
        name: "Done",
        messageTemplate: "Hi {{name}}",
        contactIds: contacts.map((contact) => contact.id),
      });

      await campaignService.updateStatus(campaign.id, "sending");
      await campaignService.updateContactStatus(
        campaign.campaignContacts[0].id,
        "sent"
      );

      const completed = await campaignService.syncCompletionStatus(campaign.id);
      expect(completed?.status).toBe("completed");
    });
  });
});
