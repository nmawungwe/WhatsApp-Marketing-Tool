import { CampaignStatus, DeliveryStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/http.js";

interface CreateCampaignInput {
  name: string;
  messageTemplate: string;
  imagePath?: string;
  contactIds: string[];
}

export class CampaignService {
  async create(input: CreateCampaignInput) {
    const uniqueContactIds = Array.from(new Set(input.contactIds));

    return prisma.$transaction(async (tx) => {
      const contacts = await tx.contact.findMany({
        where: { id: { in: uniqueContactIds } },
        select: { id: true },
      });

      if (contacts.length !== uniqueContactIds.length) {
        throw new ApiError(400, "One or more selected contacts no longer exist");
      }

      return tx.campaign.create({
        data: {
          name: input.name,
          messageTemplate: input.messageTemplate,
          imagePath: input.imagePath ?? null,
          totalContacts: contacts.length,
          campaignContacts: {
            create: contacts.map(({ id }) => ({
              contactId: id,
            })),
          },
        },
        include: { campaignContacts: true },
      });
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
    status: DeliveryStatus,
    error?: string
  ) {
    return prisma.campaignContact.update({
      where: { id: campaignContactId },
      data: {
        deliveryStatus: status,
        sentAt: status === "sent" ? new Date() : undefined,
        error: error ?? null,
      },
    });
  }

  async syncCompletionStatus(id: string) {
    const pendingCount = await prisma.campaignContact.count({
      where: {
        campaignId: id,
        deliveryStatus: {
          in: ["queued", "sending"],
        },
      },
    });

    if (pendingCount > 0) {
      return null;
    }

    return prisma.campaign.update({
      where: { id },
      data: { status: "completed" },
    });
  }

  personalizeMessage(template: string, name: string): string {
    return template.replace(/\{\{name\}\}/g, name);
  }
}
