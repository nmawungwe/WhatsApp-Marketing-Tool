import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { ContactService } from "../services/contact.service.js";
import { ApiError, asyncHandler } from "../lib/http.js";
import { parseCsv } from "../lib/csv.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isCsv =
      file.originalname.toLowerCase().endsWith(".csv") ||
      ["text/csv", "text/plain", "application/vnd.ms-excel"].includes(file.mimetype);

    if (!isCsv) {
      cb(new ApiError(400, "Only CSV files are supported"));
      return;
    }

    cb(null, true);
  },
});
const contactService = new ContactService();

const searchQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});

const deleteContactsSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(500),
});

// GET /api/contacts?search=query
router.get("/", asyncHandler(async (req, res) => {
  const { search } = searchQuerySchema.parse(req.query);
  const contacts = await contactService.getAll(search);
  const total = await contactService.count();
  res.json({ contacts, total });
}));

// POST /api/contacts/import — CSV upload
router.post(
  "/import",
  upload.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError(400, "No file uploaded");
    }

    const rows = parseCsv(req.file.buffer.toString("utf-8"));
    if (rows.length === 0) {
      throw new ApiError(400, "CSV file is empty");
    }

    const [header, ...dataRows] = rows;
    const cols = header.map((value) => value.toLowerCase());
    const nameIdx = cols.indexOf("name");
    const phoneIdx = cols.indexOf("phone");

    if (nameIdx === -1 || phoneIdx === -1) {
      throw new ApiError(400, 'CSV must have "name" and "phone" columns');
    }

    const data = dataRows.map((row) => {
      return {
        name: row[nameIdx] ?? "",
        phone: row[phoneIdx] ?? "",
      };
    });

    const result = await contactService.importFromCsv(data);
    res.json(result);
  })
);

// DELETE /api/contacts
router.delete("/", asyncHandler(async (req, res) => {
  const { ids } = deleteContactsSchema.parse(req.body);
  const result = await contactService.deleteContacts(ids);
  res.json({ deleted: result.count });
}));

export default router;
