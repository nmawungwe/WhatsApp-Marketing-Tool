import { prisma } from "../lib/prisma.js";

interface CsvRow {
  name: string;
  phone: string;
}

export class ContactService {
  async importFromCsv(data: CsvRow[]) {
    let imported = 0;
    let skipped = 0;

    for (const row of data) {
      const phone = row.phone.replace(/\D/g, "");
      if (!phone || !row.name) {
        skipped++;
        continue;
      }
      try {
        await prisma.contact.create({
          data: { name: row.name.trim(), phone },
        });
        imported++;
      } catch (e: any) {
        if (e.code === "P2002") {
          skipped++;
        } else {
          throw e;
        }
      }
    }

    return { imported, skipped };
  }

  async getAll(search?: string) {
    return prisma.contact.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { phone: { contains: search } },
            ],
          }
        : undefined,
      orderBy: { createdAt: "desc" },
    });
  }

  async deleteContacts(ids: string[]) {
    return prisma.contact.deleteMany({
      where: { id: { in: ids } },
    });
  }

  async getByIds(ids: string[]) {
    return prisma.contact.findMany({
      where: { id: { in: ids } },
    });
  }

  async count() {
    return prisma.contact.count();
  }
}
