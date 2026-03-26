# WhatsApp Marketing Tool Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a local web app for sending personalized WhatsApp marketing messages in bulk via Baileys.

**Architecture:** React SPA frontend talks to Express API backend over HTTP/WebSocket. Express enqueues messages into BullMQ (Redis). A separate worker process consumes jobs and sends messages via Baileys with randomized delays. PostgreSQL stores all persistent data. Socket.io provides real-time updates.

**Tech Stack:** React 18 + Vite + Tailwind + shadcn/ui, Express + Socket.io, Prisma + PostgreSQL, BullMQ + Redis, @whiskeysockets/baileys, Docker Compose, TypeScript throughout, Vitest for testing.

**Project Structure:**

```
whatsapp_marketing_tool/
├── docker-compose.yml
├── server/                    # Express API + Baileys Worker (shared package)
│   ├── src/
│   │   ├── index.ts           # API entry point
│   │   ├── worker.ts          # Worker entry point
│   │   ├── routes/
│   │   │   ├── contacts.ts
│   │   │   ├── campaigns.ts
│   │   │   └── session.ts
│   │   ├── services/
│   │   │   ├── contact.service.ts
│   │   │   ├── campaign.service.ts
│   │   │   ├── queue.service.ts
│   │   │   └── baileys.service.ts
│   │   ├── socket.ts          # Socket.io setup
│   │   └── lib/
│   │       ├── prisma.ts
│   │       └── redis.ts
│   ├── prisma/
│   │   └── schema.prisma
│   ├── tests/
│   ├── uploads/               # Campaign images stored here
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   ├── pages/
│   │   │   ├── ConnectionPage.tsx
│   │   │   ├── ContactsPage.tsx
│   │   │   ├── NewCampaignPage.tsx
│   │   │   └── CampaignDashboard.tsx
│   │   ├── components/
│   │   │   ├── ui/            # shadcn components
│   │   │   ├── QrCode.tsx
│   │   │   ├── CsvUpload.tsx
│   │   │   ├── MessageComposer.tsx
│   │   │   └── CampaignProgress.tsx
│   │   ├── hooks/
│   │   │   ├── useSocket.ts
│   │   │   └── useApi.ts
│   │   └── lib/
│   │       ├── api.ts         # API client
│   │       └── socket.ts      # Socket.io client
│   ├── package.json
│   └── vite.config.ts
└── docs/plans/
```

---

## Task 1: Project Scaffolding

**Files:**
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `server/src/index.ts`
- Create: `docker-compose.yml`
- Create: `.gitignore`

**Step 1: Create root .gitignore**

```gitignore
node_modules/
dist/
.env
*.log
uploads/*
!uploads/.gitkeep
.wwebjs_auth/
```

**Step 2: Create server package.json**

```json
{
  "name": "whatsapp-marketing-server",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "dev:worker": "tsx watch src/worker.ts",
    "build": "tsc",
    "test": "vitest run",
    "test:watch": "vitest",
    "db:migrate": "prisma migrate dev",
    "db:generate": "prisma generate",
    "db:push": "prisma db push"
  },
  "dependencies": {
    "@prisma/client": "^6.4.0",
    "@whiskeysockets/baileys": "^6.7.16",
    "bullmq": "^5.34.0",
    "cors": "^2.8.5",
    "express": "^4.21.0",
    "ioredis": "^5.4.2",
    "multer": "^1.4.5-lts.1",
    "socket.io": "^4.8.0",
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "@types/cors": "^2.8.17",
    "@types/express": "^5.0.0",
    "@types/multer": "^1.4.12",
    "@types/node": "^22.0.0",
    "prisma": "^6.4.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0"
  }
}
```

**Step 3: Create server tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "esModuleInterop": true,
    "strict": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

**Step 4: Create minimal Express server**

```typescript
// server/src/index.ts
import express from "express";
import cors from "cors";
import { createServer } from "http";

const app = express();
const httpServer = createServer(app);

app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`API server running on port ${PORT}`);
});
```

**Step 5: Create docker-compose.yml**

```yaml
services:
  postgres:
    image: postgres:16-alpine
    ports:
      - "5432:5432"
    environment:
      POSTGRES_DB: whatsapp_marketing
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    volumes:
      - pgdata:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redisdata:/data

volumes:
  pgdata:
  redisdata:
```

**Step 6: Install dependencies and verify server starts**

Run:
```bash
cd server && npm install
```

Run:
```bash
docker compose up -d postgres redis
```

Run:
```bash
cd server && npx tsx src/index.ts
```
Expected: "API server running on port 3000"

Test:
```bash
curl http://localhost:3000/api/health
```
Expected: `{"status":"ok"}`

**Step 7: Commit**

```bash
git add .
git commit -m "feat: scaffold server with Express, Docker Compose for Postgres + Redis"
```

---

## Task 2: Database Schema (Prisma)

**Files:**
- Create: `server/prisma/schema.prisma`
- Create: `server/src/lib/prisma.ts`

**Step 1: Create Prisma schema**

```prisma
// server/prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Contact {
  id        String   @id @default(uuid())
  phone     String   @unique
  name      String
  createdAt DateTime @default(now()) @map("created_at")

  campaignContacts CampaignContact[]

  @@map("contacts")
}

enum CampaignStatus {
  draft
  sending
  completed
  paused
  failed
}

model Campaign {
  id              String         @id @default(uuid())
  name            String
  messageTemplate String         @map("message_template")
  imagePath       String?        @map("image_path")
  status          CampaignStatus @default(draft)
  totalContacts   Int            @default(0) @map("total_contacts")
  sentCount       Int            @default(0) @map("sent_count")
  createdAt       DateTime       @default(now()) @map("created_at")
  updatedAt       DateTime       @updatedAt @map("updated_at")

  campaignContacts CampaignContact[]

  @@map("campaigns")
}

enum DeliveryStatus {
  queued
  sending
  sent
  delivered
  read
  failed
}

model CampaignContact {
  id             String         @id @default(uuid())
  campaignId     String         @map("campaign_id")
  contactId      String         @map("contact_id")
  deliveryStatus DeliveryStatus @default(queued) @map("delivery_status")
  sentAt         DateTime?      @map("sent_at")
  error          String?

  campaign Campaign @relation(fields: [campaignId], references: [id], onDelete: Cascade)
  contact  Contact  @relation(fields: [contactId], references: [id], onDelete: Cascade)

  @@unique([campaignId, contactId])
  @@map("campaign_contacts")
}

model Session {
  id          String   @id @default(uuid())
  phoneNumber String?  @map("phone_number")
  status      String   @default("disconnected")
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  @@map("sessions")
}
```

**Step 2: Create .env file for server**

```bash
# server/.env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/whatsapp_marketing"
REDIS_URL="redis://localhost:6379"
```

**Step 3: Create Prisma client singleton**

```typescript
// server/src/lib/prisma.ts
import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();
```

**Step 4: Run migration**

Run:
```bash
cd server && npx prisma migrate dev --name init
```
Expected: Migration created and applied successfully.

Run:
```bash
cd server && npx prisma generate
```

**Step 5: Verify database**

Run:
```bash
cd server && npx prisma studio
```
Expected: Opens Prisma Studio in browser showing 4 empty tables.

**Step 6: Commit**

```bash
git add .
git commit -m "feat: add Prisma schema with contacts, campaigns, campaign_contacts, sessions"
```

---

## Task 3: Contacts API

**Files:**
- Create: `server/src/services/contact.service.ts`
- Create: `server/src/routes/contacts.ts`
- Modify: `server/src/index.ts` (register route)
- Create: `server/tests/contacts.test.ts`

**Step 1: Write failing tests for contact service**

```typescript
// server/tests/contacts.test.ts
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
```

**Step 2: Run tests to verify they fail**

Run:
```bash
cd server && npx vitest run tests/contacts.test.ts
```
Expected: FAIL — ContactService not found.

**Step 3: Implement ContactService**

```typescript
// server/src/services/contact.service.ts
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
```

**Step 4: Run tests to verify they pass**

Run:
```bash
cd server && npx vitest run tests/contacts.test.ts
```
Expected: All 4 tests PASS.

**Step 5: Create contacts route**

```typescript
// server/src/routes/contacts.ts
import { Router, Request, Response } from "express";
import multer from "multer";
import { ContactService } from "../services/contact.service.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });
const contactService = new ContactService();

// GET /api/contacts?search=query
router.get("/", async (req: Request, res: Response) => {
  const search = req.query.search as string | undefined;
  const contacts = await contactService.getAll(search);
  const total = await contactService.count();
  res.json({ contacts, total });
});

// POST /api/contacts/import — CSV upload
router.post(
  "/import",
  upload.single("file"),
  async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    const csvText = req.file.buffer.toString("utf-8");
    const lines = csvText.trim().split("\n");
    const header = lines[0].toLowerCase();

    // Determine column order from header
    const cols = header.split(",").map((c) => c.trim());
    const nameIdx = cols.indexOf("name");
    const phoneIdx = cols.indexOf("phone");

    if (nameIdx === -1 || phoneIdx === -1) {
      res
        .status(400)
        .json({ error: 'CSV must have "name" and "phone" columns' });
      return;
    }

    const data = lines.slice(1).map((line) => {
      const parts = line.split(",").map((p) => p.trim());
      return { name: parts[nameIdx], phone: parts[phoneIdx] };
    });

    const result = await contactService.importFromCsv(data);
    res.json(result);
  }
);

// DELETE /api/contacts
router.delete("/", async (req: Request, res: Response) => {
  const { ids } = req.body as { ids: string[] };
  if (!ids || !Array.isArray(ids)) {
    res.status(400).json({ error: "ids array required" });
    return;
  }
  await contactService.deleteContacts(ids);
  res.json({ deleted: ids.length });
});

export default router;
```

**Step 6: Register route in index.ts**

Add to `server/src/index.ts`:
```typescript
import contactsRouter from "./routes/contacts.js";

// After app.use(express.json());
app.use("/api/contacts", contactsRouter);
```

**Step 7: Commit**

```bash
git add .
git commit -m "feat: add contacts service with CSV import, search, delete + API routes"
```

---

## Task 4: Campaigns API

**Files:**
- Create: `server/src/services/campaign.service.ts`
- Create: `server/src/routes/campaigns.ts`
- Modify: `server/src/index.ts` (register route)
- Create: `server/tests/campaigns.test.ts`

**Step 1: Write failing tests for campaign service**

```typescript
// server/tests/campaigns.test.ts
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
});
```

**Step 2: Run tests to verify they fail**

Run:
```bash
cd server && npx vitest run tests/campaigns.test.ts
```
Expected: FAIL — CampaignService not found.

**Step 3: Implement CampaignService**

```typescript
// server/src/services/campaign.service.ts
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
```

**Step 4: Run tests to verify they pass**

Run:
```bash
cd server && npx vitest run tests/campaigns.test.ts
```
Expected: All 5 tests PASS.

**Step 5: Create campaigns route**

```typescript
// server/src/routes/campaigns.ts
import { Router, Request, Response } from "express";
import multer from "multer";
import path from "path";
import { CampaignService } from "../services/campaign.service.js";

const router = Router();
const campaignService = new CampaignService();

const storage = multer.diskStorage({
  destination: path.join(process.cwd(), "uploads"),
  filename: (_req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 16 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    cb(null, allowed.includes(file.mimetype));
  },
});

// GET /api/campaigns
router.get("/", async (_req: Request, res: Response) => {
  const campaigns = await campaignService.getAll();
  res.json({ campaigns });
});

// GET /api/campaigns/:id
router.get("/:id", async (req: Request, res: Response) => {
  const campaign = await campaignService.getById(req.params.id);
  if (!campaign) {
    res.status(404).json({ error: "Campaign not found" });
    return;
  }
  res.json({ campaign });
});

// POST /api/campaigns
router.post(
  "/",
  upload.single("image"),
  async (req: Request, res: Response) => {
    const { name, messageTemplate, contactIds } = req.body;

    if (!name || !messageTemplate || !contactIds) {
      res
        .status(400)
        .json({ error: "name, messageTemplate, and contactIds are required" });
      return;
    }

    const parsedContactIds =
      typeof contactIds === "string" ? JSON.parse(contactIds) : contactIds;

    const campaign = await campaignService.create({
      name,
      messageTemplate,
      imagePath: req.file?.path,
      contactIds: parsedContactIds,
    });

    res.status(201).json({ campaign });
  }
);

// POST /api/campaigns/:id/send
router.post("/:id/send", async (req: Request, res: Response) => {
  const campaign = await campaignService.getById(req.params.id);
  if (!campaign) {
    res.status(404).json({ error: "Campaign not found" });
    return;
  }
  if (campaign.status !== "draft" && campaign.status !== "paused") {
    res.status(400).json({ error: `Cannot send campaign with status: ${campaign.status}` });
    return;
  }

  // Queue service will be wired up in Task 6
  await campaignService.updateStatus(campaign.id, "sending");

  res.json({ message: "Campaign sending started", campaignId: campaign.id });
});

// POST /api/campaigns/:id/pause
router.post("/:id/pause", async (req: Request, res: Response) => {
  await campaignService.updateStatus(req.params.id, "paused");
  res.json({ message: "Campaign paused" });
});

// POST /api/campaigns/:id/resume
router.post("/:id/resume", async (req: Request, res: Response) => {
  await campaignService.updateStatus(req.params.id, "sending");
  res.json({ message: "Campaign resumed" });
});

export default router;
```

**Step 6: Register route and create uploads directory**

Add to `server/src/index.ts`:
```typescript
import campaignsRouter from "./routes/campaigns.js";
app.use("/api/campaigns", campaignsRouter);
```

Create `server/uploads/.gitkeep` (empty file).

**Step 7: Commit**

```bash
git add .
git commit -m "feat: add campaigns service with CRUD, personalization + API routes"
```

---

## Task 5: Redis + BullMQ Queue Service

**Files:**
- Create: `server/src/lib/redis.ts`
- Create: `server/src/services/queue.service.ts`
- Create: `server/tests/queue.test.ts`

**Step 1: Create Redis connection**

```typescript
// server/src/lib/redis.ts
import IORedis from "ioredis";

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

export const redis = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
});
```

**Step 2: Write failing test for queue service**

```typescript
// server/tests/queue.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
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
});
```

**Step 3: Run test to verify it fails**

Run:
```bash
cd server && npx vitest run tests/queue.test.ts
```
Expected: FAIL — QueueService not found.

**Step 4: Implement QueueService**

```typescript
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
      // Set expiry to end of day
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
```

**Step 5: Run tests to verify they pass**

Run:
```bash
cd server && npx vitest run tests/queue.test.ts
```
Expected: All 2 tests PASS.

**Step 6: Commit**

```bash
git add .
git commit -m "feat: add BullMQ queue service with daily cap, delayed jobs, bulk enqueue"
```

---

## Task 6: Baileys WhatsApp Service

**Files:**
- Create: `server/src/services/baileys.service.ts`
- Create: `server/src/worker.ts`

**Step 1: Create Baileys service**

Note: Baileys cannot be easily unit tested (requires real WhatsApp connection), so we write the service and test manually with the QR code flow.

```typescript
// server/src/services/baileys.service.ts
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  WASocket,
  proto,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import path from "path";
import fs from "fs";
import { EventEmitter } from "events";

export class BaileysService extends EventEmitter {
  private sock: WASocket | null = null;
  private authDir: string;

  constructor() {
    super();
    this.authDir = path.join(process.cwd(), ".auth_state");
  }

  async initialize() {
    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);

    this.sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
    });

    this.sock.ev.on("creds.update", saveCreds);

    this.sock.ev.on("connection.update", (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        this.emit("qr", qr);
      }

      if (connection === "close") {
        const reason = (lastDisconnect?.error as Boom)?.output?.statusCode;
        if (reason === DisconnectReason.loggedOut) {
          this.emit("logged-out");
          // Clear auth state on logout
          if (fs.existsSync(this.authDir)) {
            fs.rmSync(this.authDir, { recursive: true });
          }
        } else {
          this.emit("disconnected", reason);
          // Auto-reconnect for non-logout disconnections
          setTimeout(() => this.initialize(), 5000);
        }
      }

      if (connection === "open") {
        const phoneNumber = this.sock?.user?.id?.split(":")[0] || "unknown";
        this.emit("connected", phoneNumber);
      }
    });

    this.sock.ev.on("messages.update", (updates) => {
      for (const update of updates) {
        if (update.update.status) {
          this.emit("message-status", {
            messageId: update.key.id,
            status: update.update.status,
          });
        }
      }
    });
  }

  async sendTextMessage(phone: string, text: string): Promise<proto.WebMessageInfo | undefined> {
    if (!this.sock) throw new Error("WhatsApp not connected");
    const jid = `${phone}@s.whatsapp.net`;
    return this.sock.sendMessage(jid, { text });
  }

  async sendImageMessage(
    phone: string,
    imagePath: string,
    caption: string
  ): Promise<proto.WebMessageInfo | undefined> {
    if (!this.sock) throw new Error("WhatsApp not connected");
    const jid = `${phone}@s.whatsapp.net`;
    const imageBuffer = fs.readFileSync(imagePath);
    return this.sock.sendMessage(jid, {
      image: imageBuffer,
      caption,
    });
  }

  isConnected(): boolean {
    return this.sock?.user !== undefined;
  }

  async disconnect() {
    if (this.sock) {
      await this.sock.logout();
      this.sock = null;
    }
  }

  getPhoneNumber(): string | null {
    return this.sock?.user?.id?.split(":")[0] || null;
  }
}
```

**Step 2: Create the worker process**

```typescript
// server/src/worker.ts
import "dotenv/config";
import { Worker } from "bullmq";
import { redis } from "./lib/redis.js";
import { BaileysService } from "./services/baileys.service.js";
import { QueueService, MessageJobData } from "./services/queue.service.js";
import { CampaignService } from "./services/campaign.service.js";
import { prisma } from "./lib/prisma.js";
import { createClient } from "redis";

const baileys = new BaileysService();
const queueService = new QueueService();
const campaignService = new CampaignService();

// Redis pub/sub for Socket.io communication
const publisher = createClient({ url: process.env.REDIS_URL || "redis://localhost:6379" });
await publisher.connect();

async function publish(event: string, data: any) {
  await publisher.publish("whatsapp-events", JSON.stringify({ event, data }));
}

// Baileys event handlers
baileys.on("qr", (qr: string) => {
  console.log("QR code received");
  publish("qr", { qr });
});

baileys.on("connected", (phoneNumber: string) => {
  console.log(`Connected as ${phoneNumber}`);
  publish("connection-status", { status: "connected", phoneNumber });
});

baileys.on("disconnected", (reason: number) => {
  console.log(`Disconnected: ${reason}`);
  publish("connection-status", { status: "disconnected", reason });
});

baileys.on("logged-out", () => {
  console.log("Logged out");
  publish("connection-status", { status: "logged-out" });
});

// Message worker
const worker = new Worker<MessageJobData>(
  "whatsapp-messages",
  async (job) => {
    const { campaignContactId, phone, message, imagePath, campaignId } = job.data;

    // Check daily cap
    if (!(await queueService.isUnderDailyCap())) {
      throw new Error("Daily message cap reached");
    }

    // Check if WhatsApp is connected
    if (!baileys.isConnected()) {
      // Pause the campaign
      if (campaignId) {
        await campaignService.updateStatus(campaignId, "paused");
        publish("campaign-update", { campaignId, status: "paused", reason: "WhatsApp disconnected" });
      }
      throw new Error("WhatsApp not connected");
    }

    // Update status to sending
    await campaignService.updateContactStatus(campaignContactId, "sending");
    publish("message-status", { campaignContactId, status: "sending" });

    // Random delay for human-like behavior (15-40 seconds)
    const delay = 15000 + Math.random() * 25000;
    await new Promise((resolve) => setTimeout(resolve, delay));

    try {
      // Send message
      if (imagePath) {
        await baileys.sendImageMessage(phone, imagePath, message);
      } else {
        await baileys.sendTextMessage(phone, message);
      }

      // Update status
      await campaignService.updateContactStatus(campaignContactId, "sent");
      await queueService.incrementDailyCount();

      if (campaignId) {
        await campaignService.incrementSentCount(campaignId);

        // Check if campaign is complete
        const campaign = await campaignService.getById(campaignId);
        if (campaign && campaign.sentCount >= campaign.totalContacts) {
          await campaignService.updateStatus(campaignId, "completed");
          publish("campaign-update", { campaignId, status: "completed" });
        }
      }

      publish("message-status", { campaignContactId, status: "sent" });
    } catch (error: any) {
      await campaignService.updateContactStatus(
        campaignContactId,
        "failed",
        error.message
      );
      publish("message-status", {
        campaignContactId,
        status: "failed",
        error: error.message,
      });
      throw error;
    }
  },
  {
    connection: redis,
    concurrency: 1,
  }
);

worker.on("failed", (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});

worker.on("completed", (job) => {
  console.log(`Job ${job.id} completed`);
});

// Start Baileys
console.log("Starting WhatsApp worker...");
await baileys.initialize();
console.log("WhatsApp worker started. Waiting for QR code scan...");
```

**Step 3: Add dotenv dependency**

Add `"dotenv": "^16.4.0"` to server/package.json dependencies and run `npm install`.

**Step 4: Commit**

```bash
git add .
git commit -m "feat: add Baileys WhatsApp service and BullMQ message worker process"
```

---

## Task 7: Socket.io Real-Time Events

**Files:**
- Create: `server/src/socket.ts`
- Modify: `server/src/index.ts` (integrate Socket.io)
- Create: `server/src/routes/session.ts`

**Step 1: Create Socket.io setup**

```typescript
// server/src/socket.ts
import { Server as HttpServer } from "http";
import { Server as SocketServer } from "socket.io";
import { createClient } from "redis";

export function setupSocket(httpServer: HttpServer) {
  const io = new SocketServer(httpServer, {
    cors: {
      origin: "http://localhost:5173",
      methods: ["GET", "POST"],
    },
  });

  // Subscribe to Redis pub/sub for events from worker process
  const subscriber = createClient({
    url: process.env.REDIS_URL || "redis://localhost:6379",
  });

  subscriber.connect().then(() => {
    subscriber.subscribe("whatsapp-events", (message) => {
      const { event, data } = JSON.parse(message);
      io.emit(event, data);
    });
  });

  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    socket.on("disconnect", () => {
      console.log("Client disconnected:", socket.id);
    });
  });

  return io;
}
```

**Step 2: Create session route**

```typescript
// server/src/routes/session.ts
import { Router, Request, Response } from "express";

const router = Router();

// GET /api/session/status
router.get("/status", async (_req: Request, res: Response) => {
  // Worker publishes status via Redis pub/sub → Socket.io
  // This endpoint provides initial status on page load
  res.json({ status: "check-socket" });
});

export default router;
```

**Step 3: Update index.ts with Socket.io and all routes**

Replace `server/src/index.ts` entirely:

```typescript
// server/src/index.ts
import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { createServer } from "http";
import { setupSocket } from "./socket.js";
import contactsRouter from "./routes/contacts.js";
import campaignsRouter from "./routes/campaigns.js";
import sessionRouter from "./routes/session.js";
import { QueueService } from "./services/queue.service.js";
import { CampaignService } from "./services/campaign.service.js";

const app = express();
const httpServer = createServer(app);

// Socket.io
const io = setupSocket(httpServer);

// Middleware
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// Routes
app.use("/api/contacts", contactsRouter);
app.use("/api/campaigns", campaignsRouter);
app.use("/api/session", sessionRouter);

// Health check
app.get("/api/health", async (_req, res) => {
  const queueService = new QueueService();
  const dailyCount = await queueService.getDailyMessageCount();
  res.json({ status: "ok", dailyMessageCount: dailyCount });
});

// Wire up campaign send to actually enqueue messages
app.post("/api/campaigns/:id/send", async (req, res) => {
  const campaignService = new CampaignService();
  const queueService = new QueueService();

  const campaign = await campaignService.getById(req.params.id);
  if (!campaign) {
    res.status(404).json({ error: "Campaign not found" });
    return;
  }

  if (campaign.status !== "draft" && campaign.status !== "paused") {
    res.status(400).json({ error: `Cannot send campaign with status: ${campaign.status}` });
    return;
  }

  // Build message list with personalization
  const messages = campaign.campaignContacts
    .filter((cc) => cc.deliveryStatus === "queued" || cc.deliveryStatus === "failed")
    .map((cc) => ({
      campaignContactId: cc.id,
      phone: cc.contact.phone,
      message: campaignService.personalizeMessage(
        campaign.messageTemplate,
        cc.contact.name
      ),
    }));

  // Enqueue
  await queueService.enqueueCampaign(campaign.id, messages, campaign.imagePath ?? undefined);
  await campaignService.updateStatus(campaign.id, "sending");

  res.json({ message: "Campaign sending started", queued: messages.length });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`API server running on port ${PORT}`);
});
```

**Step 4: Commit**

```bash
git add .
git commit -m "feat: add Socket.io with Redis pub/sub for real-time worker-to-frontend events"
```

---

## Task 8: Frontend Scaffolding

**Files:**
- Create: `frontend/` (via Vite)
- Configure: Tailwind, shadcn/ui, React Router, Socket.io client

**Step 1: Create Vite React TypeScript project**

Run:
```bash
cd /Users/nyashamawungwe/Documents/Projects/whatsapp_marketing_tool && npm create vite@latest frontend -- --template react-ts
```

**Step 2: Install dependencies**

Run:
```bash
cd frontend && npm install react-router-dom socket.io-client @tanstack/react-query papaparse lucide-react clsx tailwind-merge class-variance-authority
npm install -D @types/papaparse tailwindcss @tailwindcss/vite
```

**Step 3: Configure Tailwind**

Update `frontend/vite.config.ts`:
```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    proxy: {
      "/api": "http://localhost:3000",
      "/socket.io": {
        target: "http://localhost:3000",
        ws: true,
      },
    },
  },
});
```

Replace `frontend/src/index.css`:
```css
@import "tailwindcss";
```

**Step 4: Set up shadcn/ui**

Run:
```bash
cd frontend && npx shadcn@latest init
```
Select: New York style, Zinc base color, CSS variables.

Install commonly needed components:
```bash
npx shadcn@latest add button card input table badge progress tabs dialog
```

**Step 5: Create API client and Socket.io hook**

```typescript
// frontend/src/lib/api.ts
const BASE_URL = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      ...options?.headers,
      ...(options?.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(error.error || "Request failed");
  }

  return res.json();
}

export const api = {
  // Contacts
  getContacts: (search?: string) =>
    request<{ contacts: any[]; total: number }>(
      `/contacts${search ? `?search=${encodeURIComponent(search)}` : ""}`
    ),
  importContacts: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ imported: number; skipped: number }>("/contacts/import", {
      method: "POST",
      body: form,
    });
  },
  deleteContacts: (ids: string[]) =>
    request<{ deleted: number }>("/contacts", {
      method: "DELETE",
      body: JSON.stringify({ ids }),
    }),

  // Campaigns
  getCampaigns: () => request<{ campaigns: any[] }>("/campaigns"),
  getCampaign: (id: string) => request<{ campaign: any }>(`/campaigns/${id}`),
  createCampaign: (data: FormData) =>
    request<{ campaign: any }>("/campaigns", {
      method: "POST",
      body: data,
    }),
  sendCampaign: (id: string) =>
    request<{ message: string; queued: number }>(`/campaigns/${id}/send`, {
      method: "POST",
    }),
  pauseCampaign: (id: string) =>
    request<{ message: string }>(`/campaigns/${id}/pause`, {
      method: "POST",
    }),

  // Health
  getHealth: () => request<{ status: string; dailyMessageCount: number }>("/health"),
};
```

```typescript
// frontend/src/lib/socket.ts
import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io("/", {
      transports: ["websocket", "polling"],
    });
  }
  return socket;
}
```

```typescript
// frontend/src/hooks/useSocket.ts
import { useEffect, useState } from "react";
import { getSocket } from "../lib/socket";

export function useSocket<T>(event: string, initialValue: T): T {
  const [data, setData] = useState<T>(initialValue);

  useEffect(() => {
    const socket = getSocket();
    const handler = (newData: T) => setData(newData);
    socket.on(event, handler);
    return () => {
      socket.off(event, handler);
    };
  }, [event]);

  return data;
}
```

**Step 6: Create App.tsx with routing**

```tsx
// frontend/src/App.tsx
import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ConnectionPage from "./pages/ConnectionPage";
import ContactsPage from "./pages/ContactsPage";
import NewCampaignPage from "./pages/NewCampaignPage";
import CampaignDashboard from "./pages/CampaignDashboard";
import CampaignDetail from "./pages/CampaignDetail";

const queryClient = new QueryClient();

function Nav() {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `px-4 py-2 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? "bg-primary text-primary-foreground"
        : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <nav className="border-b bg-background">
      <div className="container mx-auto flex items-center gap-2 p-4">
        <span className="font-bold text-lg mr-6">WA Marketing</span>
        <NavLink to="/" className={linkClass}>Connection</NavLink>
        <NavLink to="/contacts" className={linkClass}>Contacts</NavLink>
        <NavLink to="/campaigns/new" className={linkClass}>New Campaign</NavLink>
        <NavLink to="/campaigns" className={linkClass}>Campaigns</NavLink>
      </div>
    </nav>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <div className="min-h-screen bg-background text-foreground">
          <Nav />
          <main className="container mx-auto p-6">
            <Routes>
              <Route path="/" element={<ConnectionPage />} />
              <Route path="/contacts" element={<ContactsPage />} />
              <Route path="/campaigns/new" element={<NewCampaignPage />} />
              <Route path="/campaigns" element={<CampaignDashboard />} />
              <Route path="/campaigns/:id" element={<CampaignDetail />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
```

**Step 7: Create placeholder pages**

Create each page file with a placeholder:

```tsx
// frontend/src/pages/ConnectionPage.tsx
export default function ConnectionPage() {
  return <div>Connection Page — TODO</div>;
}
```

```tsx
// frontend/src/pages/ContactsPage.tsx
export default function ContactsPage() {
  return <div>Contacts Page — TODO</div>;
}
```

```tsx
// frontend/src/pages/NewCampaignPage.tsx
export default function NewCampaignPage() {
  return <div>New Campaign Page — TODO</div>;
}
```

```tsx
// frontend/src/pages/CampaignDashboard.tsx
export default function CampaignDashboard() {
  return <div>Campaign Dashboard — TODO</div>;
}
```

```tsx
// frontend/src/pages/CampaignDetail.tsx
export default function CampaignDetail() {
  return <div>Campaign Detail — TODO</div>;
}
```

**Step 8: Verify frontend runs**

Run:
```bash
cd frontend && npm run dev
```
Expected: Opens at http://localhost:5173 with nav bar and placeholder pages. Navigation between pages works.

**Step 9: Commit**

```bash
git add .
git commit -m "feat: scaffold React frontend with routing, API client, Socket.io, shadcn/ui"
```

---

## Task 9: Connection Page (QR Code)

**Files:**
- Modify: `frontend/src/pages/ConnectionPage.tsx`

**Step 1: Implement ConnectionPage**

```tsx
// frontend/src/pages/ConnectionPage.tsx
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getSocket } from "@/lib/socket";
import { api } from "@/lib/api";

type ConnectionStatus = "disconnected" | "waiting-qr" | "connected" | "logged-out";

export default function ConnectionPage() {
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(null);
  const [dailyCount, setDailyCount] = useState(0);

  useEffect(() => {
    const socket = getSocket();

    socket.on("qr", ({ qr }: { qr: string }) => {
      setQrCode(qr);
      setStatus("waiting-qr");
    });

    socket.on("connection-status", ({ status: s, phoneNumber: p }: any) => {
      if (s === "connected") {
        setStatus("connected");
        setPhoneNumber(p);
        setQrCode(null);
      } else if (s === "disconnected") {
        setStatus("disconnected");
        setPhoneNumber(null);
      } else if (s === "logged-out") {
        setStatus("logged-out");
        setPhoneNumber(null);
        setQrCode(null);
      }
    });

    // Fetch initial health
    api.getHealth().then((h) => setDailyCount(h.dailyMessageCount)).catch(() => {});

    return () => {
      socket.off("qr");
      socket.off("connection-status");
    };
  }, []);

  const statusBadge = {
    disconnected: <Badge variant="destructive">Disconnected</Badge>,
    "waiting-qr": <Badge variant="secondary">Scan QR Code</Badge>,
    connected: <Badge className="bg-green-600 text-white">Connected</Badge>,
    "logged-out": <Badge variant="destructive">Logged Out</Badge>,
  };

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            WhatsApp Connection
            {statusBadge[status]}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {status === "disconnected" && (
            <p className="text-muted-foreground">
              Starting WhatsApp worker... Make sure the worker process is running.
            </p>
          )}

          {status === "waiting-qr" && qrCode && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Scan this QR code with WhatsApp on your phone:
                <br />
                Settings &gt; Linked Devices &gt; Link a Device
              </p>
              <div className="flex justify-center p-4 bg-white rounded-lg">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=256x256&data=${encodeURIComponent(qrCode)}`}
                  alt="WhatsApp QR Code"
                  className="w-64 h-64"
                />
              </div>
              <p className="text-xs text-muted-foreground text-center">
                QR code refreshes automatically
              </p>
            </div>
          )}

          {status === "connected" && (
            <div className="space-y-3">
              <p className="text-lg">
                Connected as <span className="font-mono font-bold">+{phoneNumber}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                Daily messages sent: <span className="font-bold">{dailyCount}</span> / 200
              </p>
            </div>
          )}

          {status === "logged-out" && (
            <p className="text-muted-foreground">
              Session expired. Restart the worker to get a new QR code.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
```

**Step 2: Verify it renders**

Run frontend and visit http://localhost:5173/. Should show "Disconnected" state cleanly.

**Step 3: Commit**

```bash
git add .
git commit -m "feat: implement Connection page with QR code display and status tracking"
```

---

## Task 10: Contacts Page

**Files:**
- Modify: `frontend/src/pages/ContactsPage.tsx`

**Step 1: Implement ContactsPage**

```tsx
// frontend/src/pages/ContactsPage.tsx
import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/api";
import { Upload, Trash2, Search } from "lucide-react";

export default function ContactsPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const { data, isLoading } = useQuery({
    queryKey: ["contacts", search],
    queryFn: () => api.getContacts(search || undefined),
  });

  const importMutation = useMutation({
    mutationFn: (file: File) => api.importContacts(file),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      alert(`Imported ${result.imported} contacts, skipped ${result.skipped} duplicates`);
    },
    onError: (err: Error) => alert(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (ids: string[]) => api.deleteContacts(ids),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      setSelected(new Set());
    },
  });

  const contacts = data?.contacts ?? [];
  const total = data?.total ?? 0;

  const toggleSelect = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const toggleAll = () => {
    if (selected.size === contacts.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(contacts.map((c) => c.id)));
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Contacts ({total})</span>
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) importMutation.mutate(file);
                  e.target.value = "";
                }}
              />
              <Button
                onClick={() => fileInputRef.current?.click()}
                disabled={importMutation.isPending}
              >
                <Upload className="w-4 h-4 mr-2" />
                {importMutation.isPending ? "Importing..." : "Upload CSV"}
              </Button>
              {selected.size > 0 && (
                <Button
                  variant="destructive"
                  onClick={() => deleteMutation.mutate([...selected])}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete ({selected.size})
                </Button>
              )}
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search contacts..."
              className="pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {isLoading ? (
            <p className="text-muted-foreground">Loading...</p>
          ) : contacts.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">
              No contacts yet. Upload a CSV file with "name" and "phone" columns.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <input
                      type="checkbox"
                      checked={selected.size === contacts.length && contacts.length > 0}
                      onChange={toggleAll}
                    />
                  </TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Phone</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contacts.map((contact) => (
                  <TableRow key={contact.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={selected.has(contact.id)}
                        onChange={() => toggleSelect(contact.id)}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{contact.name}</TableCell>
                    <TableCell className="font-mono">{contact.phone}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
```

**Step 2: Verify it renders**

Run frontend, navigate to /contacts. Should show empty state with "Upload CSV" button.

**Step 3: Commit**

```bash
git add .
git commit -m "feat: implement Contacts page with CSV upload, search, select, delete"
```

---

## Task 11: New Campaign Page

**Files:**
- Modify: `frontend/src/pages/NewCampaignPage.tsx`

**Step 1: Implement NewCampaignPage**

```tsx
// frontend/src/pages/NewCampaignPage.tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { Send, ImagePlus, X } from "lucide-react";

type Step = "contacts" | "compose" | "review";

export default function NewCampaignPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("contacts");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [campaignName, setCampaignName] = useState("");
  const [messageTemplate, setMessageTemplate] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const { data: contactsData } = useQuery({
    queryKey: ["contacts", search],
    queryFn: () => api.getContacts(search || undefined),
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.append("name", campaignName);
      form.append("messageTemplate", messageTemplate);
      form.append("contactIds", JSON.stringify([...selectedIds]));
      if (imageFile) form.append("image", imageFile);
      return api.createCampaign(form);
    },
    onSuccess: async (data) => {
      // Immediately send
      await api.sendCampaign(data.campaign.id);
      navigate(`/campaigns/${data.campaign.id}`);
    },
    onError: (err: Error) => alert(err.message),
  });

  const contacts = contactsData?.contacts ?? [];
  const selectedContacts = contacts.filter((c) => selectedIds.has(c.id));
  const sampleName = selectedContacts[0]?.name || "John";
  const previewMessage = messageTemplate.replace(/\{\{name\}\}/g, sampleName);
  const estimatedMinutes = Math.ceil((selectedIds.size * 32.5) / 60);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const toggleAll = () => {
    if (selectedIds.size === contacts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(contacts.map((c) => c.id)));
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Step indicators */}
      <div className="flex gap-2">
        {(["contacts", "compose", "review"] as Step[]).map((s, i) => (
          <Badge
            key={s}
            variant={step === s ? "default" : "secondary"}
            className="cursor-pointer"
            onClick={() => {
              if (s === "contacts") setStep(s);
              if (s === "compose" && selectedIds.size > 0) setStep(s);
              if (s === "review" && messageTemplate) setStep(s);
            }}
          >
            {i + 1}. {s.charAt(0).toUpperCase() + s.slice(1)}
          </Badge>
        ))}
      </div>

      {/* Step 1: Select Contacts */}
      {step === "contacts" && (
        <Card>
          <CardHeader>
            <CardTitle>Select Contacts ({selectedIds.size} selected)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              placeholder="Search contacts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {contacts.length === 0 ? (
              <p className="text-muted-foreground text-center py-4">
                No contacts. Upload contacts first.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === contacts.length && contacts.length > 0}
                        onChange={toggleAll}
                      />
                    </TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Phone</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contacts.map((contact) => (
                    <TableRow key={contact.id}>
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(contact.id)}
                          onChange={() => toggleSelect(contact.id)}
                        />
                      </TableCell>
                      <TableCell>{contact.name}</TableCell>
                      <TableCell className="font-mono">{contact.phone}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="flex justify-end">
              <Button onClick={() => setStep("compose")} disabled={selectedIds.size === 0}>
                Next: Compose Message
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Compose Message */}
      {step === "compose" && (
        <Card>
          <CardHeader>
            <CardTitle>Compose Message</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium">Campaign Name</label>
              <Input
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="e.g., March Sale Announcement"
              />
            </div>

            <div>
              <label className="text-sm font-medium">Message</label>
              <div className="space-y-2">
                <textarea
                  className="w-full min-h-[120px] p-3 border rounded-md text-sm resize-y bg-background"
                  value={messageTemplate}
                  onChange={(e) => setMessageTemplate(e.target.value)}
                  placeholder="Hi {{name}}, check out our latest deals..."
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setMessageTemplate((t) => t + "{{name}}")
                  }
                >
                  Insert {"{{name}}"}
                </Button>
              </div>
            </div>

            <div>
              <label className="text-sm font-medium">Image (optional)</label>
              {imagePreview ? (
                <div className="relative inline-block mt-2">
                  <img src={imagePreview} alt="Preview" className="max-w-xs rounded-md" />
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute top-1 right-1 h-6 w-6"
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview(null);
                    }}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ) : (
                <label className="flex items-center gap-2 mt-2 cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                  <ImagePlus className="h-4 w-4" />
                  <span>Add image</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleImageChange}
                  />
                </label>
              )}
            </div>

            {messageTemplate && (
              <div className="p-3 bg-muted rounded-md">
                <p className="text-xs font-medium text-muted-foreground mb-1">
                  Preview (for {sampleName}):
                </p>
                <p className="text-sm whitespace-pre-wrap">{previewMessage}</p>
              </div>
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep("contacts")}>
                Back
              </Button>
              <Button
                onClick={() => setStep("review")}
                disabled={!campaignName || !messageTemplate}
              >
                Next: Review
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Review & Send */}
      {step === "review" && (
        <Card>
          <CardHeader>
            <CardTitle>Review Campaign</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-muted-foreground">Campaign:</span>
                <p className="font-medium">{campaignName}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Recipients:</span>
                <p className="font-medium">{selectedIds.size} contacts</p>
              </div>
              <div>
                <span className="text-muted-foreground">Est. time:</span>
                <p className="font-medium">~{estimatedMinutes} minutes</p>
              </div>
              <div>
                <span className="text-muted-foreground">Image:</span>
                <p className="font-medium">{imageFile ? imageFile.name : "None"}</p>
              </div>
            </div>

            <div className="p-3 bg-muted rounded-md">
              <p className="text-xs font-medium text-muted-foreground mb-1">Message preview:</p>
              <p className="text-sm whitespace-pre-wrap">{previewMessage}</p>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep("compose")}>
                Back
              </Button>
              <Button
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending}
              >
                <Send className="w-4 h-4 mr-2" />
                {createMutation.isPending ? "Sending..." : "Send Campaign"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
```

**Step 2: Verify it renders**

Run frontend, navigate to /campaigns/new. Should show 3-step wizard.

**Step 3: Commit**

```bash
git add .
git commit -m "feat: implement New Campaign page with contact selection, message composer, review"
```

---

## Task 12: Campaign Dashboard & Detail Pages

**Files:**
- Modify: `frontend/src/pages/CampaignDashboard.tsx`
- Modify: `frontend/src/pages/CampaignDetail.tsx`

**Step 1: Implement CampaignDashboard**

```tsx
// frontend/src/pages/CampaignDashboard.tsx
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/api";

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  draft: "secondary",
  sending: "default",
  completed: "outline",
  paused: "secondary",
  failed: "destructive",
};

export default function CampaignDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["campaigns"],
    queryFn: api.getCampaigns,
    refetchInterval: 5000,
  });

  const campaigns = data?.campaigns ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Campaigns</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : campaigns.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">
            No campaigns yet. Create your first campaign.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.map((campaign) => (
                <TableRow key={campaign.id}>
                  <TableCell>
                    <Link
                      to={`/campaigns/${campaign.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {campaign.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant[campaign.status] || "secondary"}>
                      {campaign.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {campaign.sentCount} / {campaign.totalContacts}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {new Date(campaign.createdAt).toLocaleDateString()}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
```

**Step 2: Implement CampaignDetail**

```tsx
// frontend/src/pages/CampaignDetail.tsx
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { Pause, Play } from "lucide-react";

const deliveryColors: Record<string, string> = {
  queued: "bg-gray-100 text-gray-700",
  sending: "bg-blue-100 text-blue-700",
  sent: "bg-green-100 text-green-700",
  delivered: "bg-green-200 text-green-800",
  read: "bg-emerald-200 text-emerald-800",
  failed: "bg-red-100 text-red-700",
};

export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["campaign", id],
    queryFn: () => api.getCampaign(id!),
    refetchInterval: 5000,
  });

  const pauseMutation = useMutation({
    mutationFn: () => api.pauseCampaign(id!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaign", id] }),
  });

  const resumeMutation = useMutation({
    mutationFn: () => api.sendCampaign(id!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaign", id] }),
  });

  // Listen for real-time updates
  useEffect(() => {
    const socket = getSocket();

    const onMessageStatus = () => {
      queryClient.invalidateQueries({ queryKey: ["campaign", id] });
    };

    const onCampaignUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ["campaign", id] });
    };

    socket.on("message-status", onMessageStatus);
    socket.on("campaign-update", onCampaignUpdate);

    return () => {
      socket.off("message-status", onMessageStatus);
      socket.off("campaign-update", onCampaignUpdate);
    };
  }, [id, queryClient]);

  if (isLoading || !data) {
    return <p className="text-muted-foreground">Loading...</p>;
  }

  const campaign = data.campaign;
  const progress =
    campaign.totalContacts > 0
      ? (campaign.sentCount / campaign.totalContacts) * 100
      : 0;

  const statusCounts = campaign.campaignContacts.reduce(
    (acc: Record<string, number>, cc: any) => {
      acc[cc.deliveryStatus] = (acc[cc.deliveryStatus] || 0) + 1;
      return acc;
    },
    {}
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>{campaign.name}</span>
            <div className="flex items-center gap-2">
              <Badge>{campaign.status}</Badge>
              {campaign.status === "sending" && (
                <Button variant="outline" size="sm" onClick={() => pauseMutation.mutate()}>
                  <Pause className="w-4 h-4 mr-1" /> Pause
                </Button>
              )}
              {campaign.status === "paused" && (
                <Button variant="outline" size="sm" onClick={() => resumeMutation.mutate()}>
                  <Play className="w-4 h-4 mr-1" /> Resume
                </Button>
              )}
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span>
                {campaign.sentCount} / {campaign.totalContacts} sent
              </span>
              <span>{Math.round(progress)}%</span>
            </div>
            <Progress value={progress} />
          </div>

          <div className="flex gap-3 flex-wrap">
            {Object.entries(statusCounts).map(([status, count]) => (
              <div key={status} className={`px-3 py-1 rounded-full text-xs font-medium ${deliveryColors[status] || ""}`}>
                {status}: {count as number}
              </div>
            ))}
          </div>

          <div className="p-3 bg-muted rounded-md">
            <p className="text-xs font-medium text-muted-foreground mb-1">Message template:</p>
            <p className="text-sm whitespace-pre-wrap">{campaign.messageTemplate}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recipients</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Sent At</TableHead>
                <TableHead>Error</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaign.campaignContacts.map((cc: any) => (
                <TableRow key={cc.id}>
                  <TableCell className="font-medium">{cc.contact.name}</TableCell>
                  <TableCell className="font-mono">{cc.contact.phone}</TableCell>
                  <TableCell>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${deliveryColors[cc.deliveryStatus] || ""}`}>
                      {cc.deliveryStatus}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {cc.sentAt ? new Date(cc.sentAt).toLocaleTimeString() : "—"}
                  </TableCell>
                  <TableCell className="text-destructive text-xs">{cc.error || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
```

**Step 3: Verify both pages render**

Run frontend, check /campaigns and /campaigns/:id routes.

**Step 4: Commit**

```bash
git add .
git commit -m "feat: implement Campaign Dashboard and Campaign Detail pages with real-time updates"
```

---

## Task 13: Final Integration & Docker Setup

**Files:**
- Create: `server/Dockerfile`
- Create: `frontend/Dockerfile`
- Modify: `docker-compose.yml` (add api, worker, frontend services)
- Create: `frontend/.env`

**Step 1: Create server Dockerfile**

```dockerfile
# server/Dockerfile
FROM node:20-slim

WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci
RUN npx prisma generate
COPY . .

EXPOSE 3000
CMD ["npx", "tsx", "src/index.ts"]
```

**Step 2: Create frontend Dockerfile**

```dockerfile
# frontend/Dockerfile
FROM node:20-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

Create `frontend/nginx.conf`:
```nginx
server {
    listen 80;
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://api:3000;
    }

    location /socket.io {
        proxy_pass http://api:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

**Step 3: Update docker-compose.yml with all services**

```yaml
services:
  postgres:
    image: postgres:16-alpine
    ports:
      - "5432:5432"
    environment:
      POSTGRES_DB: whatsapp_marketing
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    volumes:
      - pgdata:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redisdata:/data

  api:
    build: ./server
    ports:
      - "3000:3000"
    depends_on:
      - postgres
      - redis
    environment:
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/whatsapp_marketing
      REDIS_URL: redis://redis:6379
    volumes:
      - uploads:/app/uploads
    command: >
      sh -c "npx prisma migrate deploy && npx tsx src/index.ts"

  worker:
    build: ./server
    depends_on:
      - postgres
      - redis
    environment:
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/whatsapp_marketing
      REDIS_URL: redis://redis:6379
    volumes:
      - uploads:/app/uploads
      - auth_state:/app/.auth_state
    command: npx tsx src/worker.ts

  frontend:
    build: ./frontend
    ports:
      - "8080:80"
    depends_on:
      - api

volumes:
  pgdata:
  redisdata:
  uploads:
  auth_state:
```

**Step 4: Test Docker Compose build**

Run:
```bash
docker compose build
```
Expected: All services build successfully.

Run:
```bash
docker compose up -d
```
Expected: All services start. Frontend at http://localhost:8080.

**Step 5: Commit**

```bash
git add .
git commit -m "feat: add Docker Compose setup with all services, Dockerfiles, nginx config"
```

---

## Development Workflow (for local dev without Docker)

```bash
# Terminal 1: Start Postgres + Redis
docker compose up -d postgres redis

# Terminal 2: Run API server
cd server && npm run dev

# Terminal 3: Run WhatsApp worker
cd server && npm run dev:worker

# Terminal 4: Run frontend
cd frontend && npm run dev
```

Open http://localhost:5173 in browser.
