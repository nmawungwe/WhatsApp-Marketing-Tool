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
          if (fs.existsSync(this.authDir)) {
            fs.rmSync(this.authDir, { recursive: true });
          }
        } else {
          this.emit("disconnected", reason);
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
