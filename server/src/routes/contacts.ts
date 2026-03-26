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
