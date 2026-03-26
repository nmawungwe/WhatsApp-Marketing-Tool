import { prisma } from "../lib/prisma.js";

interface CsvRow {
  name: string;
  phone: string;
}

export class ContactService {
  async importFromCsv(data: CsvRow[]) {
    let skipped = 0;
    const uniqueContacts: CsvRow[] = [];
    const seenPhones = new Set<string>();

    for (const row of data) {
      const phone = row.phone.replace(/\D/g, "");
      const name = row.name.trim();

      if (!phone || !name) {
        skipped++;
        continue;
      }

      if (seenPhones.has(phone)) {
        skipped++;
        continue;
      }

      seenPhones.add(phone);
      uniqueContacts.push({ name, phone });
    }

    if (uniqueContacts.length === 0) {
      return { imported: 0, skipped };
    }

    const result = await prisma.contact.createMany({
      data: uniqueContacts,
      skipDuplicates: true,
    });

    skipped += uniqueContacts.length - result.count;

    return { imported: result.count, skipped };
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
