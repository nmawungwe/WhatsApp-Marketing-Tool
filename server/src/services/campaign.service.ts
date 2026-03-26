import { CampaignStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

interface CreateCampaignInput {
  name: string;
  messageTemplate: string;
  imagePath?: string;
  contactIds: string[];
}

export class CampaignService {
  async create(input: CreateCampaignInput) {
    return prisma.campaign.create({
      data: {
        name: input.name,
        messageTemplate: input.messageTemplate,
        imagePath: input.imagePath ?? null,
        totalContacts: input.contactIds.length,
        campaignContacts: {
          create: input.contactIds.map((contactId) => ({
            contactId,
          })),
        },
      },
      include: { campaignContacts: true },
    });
  }

  async getAll() {
    return prisma.campaign.findMany({
      orderBy: { createdAt: "desc" },
    });
  }

  async getById(id: string) {
    return prisma.campaign.findUnique({
      where: { id },
      include: {
        campaignContacts: {
          include: { contact: true },
          orderBy: { contact: { name: "asc" } },
        },
      },
    });
  }

  async updateStatus(id: string, status: CampaignStatus) {
    return prisma.campaign.update({
      where: { id },
      data: { status },
    });
  }

  async incrementSentCount(id: string) {
    return prisma.campaign.update({
      where: { id },
      data: { sentCount: { increment: 1 } },
    });
  }

  async updateContactStatus(
    campaignContactId: string,
    status: string,
    error?: string
  ) {
    return prisma.campaignContact.update({
      where: { id: campaignContactId },
      data: {
        deliveryStatus: status as any,
        sentAt: status === "sent" ? new Date() : undefined,
        error: error ?? undefined,
      },
    });
  }

  personalizeMessage(template: string, name: string): string {
    return template.replace(/\{\{name\}\}/g, name);
  }
}
