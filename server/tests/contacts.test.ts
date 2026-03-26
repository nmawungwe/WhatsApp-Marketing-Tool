import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { ContactService } from "../src/services/contact.service.js";

const service = new ContactService();

beforeEach(async () => {
  await prisma.campaignContact.deleteMany();
  await prisma.campaign.deleteMany();
  await prisma.contact.deleteMany();
});

describe("ContactService", () => {
  describe("importFromCsv", () => {
    it("imports contacts from parsed CSV data", async () => {
      const data = [
        { name: "John Doe", phone: "263771234567" },
        { name: "Jane Smith", phone: "263771234568" },
      ];
      const result = await service.importFromCsv(data);
      expect(result.imported).toBe(2);
      expect(result.skipped).toBe(0);
    });

    it("skips duplicate phone numbers", async () => {
      await service.importFromCsv([{ name: "John", phone: "263771234567" }]);
      const result = await service.importFromCsv([
        { name: "John Again", phone: "263771234567" },
        { name: "Jane", phone: "263771234568" },
      ]);
      expect(result.imported).toBe(1);
      expect(result.skipped).toBe(1);
    });
  });

  describe("getAll", () => {
    it("returns all contacts with search", async () => {
      await service.importFromCsv([
        { name: "John Doe", phone: "263771234567" },
        { name: "Jane Smith", phone: "263771234568" },
      ]);
      const all = await service.getAll();
      expect(all).toHaveLength(2);

      const searched = await service.getAll("Jane");
      expect(searched).toHaveLength(1);
      expect(searched[0].name).toBe("Jane Smith");
    });
  });

  describe("deleteContacts", () => {
    it("deletes contacts by ids", async () => {
      await service.importFromCsv([
        { name: "John", phone: "263771234567" },
        { name: "Jane", phone: "263771234568" },
      ]);
      const contacts = await service.getAll();
      await service.deleteContacts([contacts[0].id]);
      const remaining = await service.getAll();
      expect(remaining).toHaveLength(1);
    });
  });
});
