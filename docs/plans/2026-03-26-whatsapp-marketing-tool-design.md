# WhatsApp Marketing Tool - Design Document

**Date:** 2026-03-26
**Status:** Approved

## Overview

A single-user web application for sending personalized WhatsApp marketing messages (text + image + links) to contacts uploaded via CSV. Uses Baileys (unofficial WhatsApp WebSocket library) for message sending. Runs locally via Docker Compose.

## Architecture

```
┌──────────────┐     HTTP/WS      ┌──────────────┐     BullMQ/Redis    ┌──────────────┐
│  React SPA   │ <──────────────> │  Express API  │ <────────────────> │   WhatsApp   │
│  (Vite)      │                  │  + Socket.io  │                    │   Worker     │
│  Port 5173   │                  │  Port 3000    │                    │  (Baileys)   │
└──────────────┘                  └──────┬───────┘                    └──────────────┘
                                         │
                                  ┌──────┴───────┐
                                  │  PostgreSQL   │
                                  │  + Redis      │
                                  └──────────────┘
```

### Components

- **React SPA (Vite + Tailwind + shadcn/ui):** The UI. Runs on port 5173 in dev.
- **Express API + Socket.io (Port 3000):** REST endpoints for CRUD operations. Socket.io for real-time QR code display and delivery status updates. Enqueues messages into BullMQ.
- **WhatsApp Worker (Baileys):** Separate Node.js process. Consumes message jobs from BullMQ. Sends messages via Baileys with randomized delays. Emits status events through Redis pub/sub.
- **PostgreSQL:** Stores contacts, campaigns, message delivery statuses, session data.
- **Redis:** Backs BullMQ job queue.

### Why process separation?

The Baileys worker runs independently from the API server. If Baileys disconnects or crashes, the web UI stays up. You reconnect by scanning the QR code again without losing campaign data.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + Tailwind CSS + shadcn/ui |
| Backend API | Express.js + Socket.io |
| Database | PostgreSQL (via Prisma ORM) |
| Job Queue | BullMQ + Redis |
| WhatsApp | @whiskeysockets/baileys |
| Deployment | Docker Compose (local) |

## Data Model

### contacts

| Column | Type | Notes |
|--------|------|-------|
| id | UUID | Primary key |
| phone | VARCHAR | International format (e.g., 263771234567), unique |
| name | VARCHAR | From CSV |
| created_at | TIMESTAMP | |

### campaigns

| Column | Type | Notes |
|--------|------|-------|
| id | UUID | Primary key |
| name | VARCHAR | User-provided campaign name |
| message_template | TEXT | Message text with `{{name}}` placeholders |
| image_path | VARCHAR | Optional, local file path to uploaded image |
| status | ENUM | draft / sending / completed / paused / failed |
| total_contacts | INTEGER | Denormalized count |
| sent_count | INTEGER | Denormalized count, updated as messages send |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

### campaign_contacts

| Column | Type | Notes |
|--------|------|-------|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| contact_id | UUID | FK to contacts |
| delivery_status | ENUM | queued / sending / sent / delivered / read / failed |
| sent_at | TIMESTAMP | When message was actually sent |
| error | TEXT | Error message if failed |

### sessions

| Column | Type | Notes |
|--------|------|-------|
| id | UUID | Primary key |
| phone_number | VARCHAR | Connected WhatsApp number |
| status | ENUM | connected / disconnected |
| auth_creds | JSON | Baileys session credentials |
| updated_at | TIMESTAMP | |

## UI Screens

### 1. Connection Screen (Landing Page)

- Displays QR code when disconnected (pushed via Socket.io from worker)
- Shows "Connected as +263..." with green status indicator when linked
- Disconnect button
- First screen the user sees on app open

### 2. Contacts Screen

- **Upload CSV** button: parses file, shows preview table, confirm to import
- CSV format: `name,phone` (e.g., `John Doe,263771234567`)
- Table of all contacts with search
- Total count display
- Delete individual or bulk delete
- Duplicate phone numbers skipped on import

### 3. New Campaign Screen

- **Step 1 - Select Contacts:** Checkbox select all, or search/filter and select specific contacts
- **Step 2 - Compose Message:** Text area with `{{name}}` variable insertion button. Image upload with preview. Live message preview showing sample substitution.
- **Step 3 - Review:** Total recipients, message preview, estimated send time (~3 msgs/min)
- **Send button:** Creates campaign, redirects to campaign detail

### 4. Campaign Dashboard

- List of all campaigns with status badges
- Click into campaign: real-time progress bar, counts (sent / delivered / read / failed)
- Pause / Resume / Cancel buttons for active campaigns
- Per-recipient status table

## Message Sending Logic

### Flow

1. User hits "Send Campaign"
2. API creates campaign record + one `campaign_contact` row per recipient (status: `queued`)
3. API enqueues one BullMQ job per recipient
4. Worker picks up jobs one at a time (concurrency: 1)
5. For each message:
   - Wait random delay (20-45 seconds)
   - Replace `{{name}}` with contact's name
   - Send via Baileys (text + optional image as caption)
   - Update `campaign_contact.delivery_status` to `sent`
   - Emit Socket.io event for real-time UI update
6. Baileys `message_ack` events update status to `delivered` or `read`

### Anti-Ban Measures

| Measure | Implementation |
|---------|---------------|
| Random delays | 20-45 second random wait between each message |
| Personalization | `{{name}}` substitution ensures no two messages are identical |
| Daily cap | Hard limit of 200 messages/day (configurable) |
| Pause on disconnect | If Baileys disconnects mid-campaign, auto-pause campaign |
| Rate display | UI shows current sending rate and daily message count |

### Sending Speed

- ~3 messages per minute (with random delays)
- 100 contacts: ~35 minutes
- 200 contacts: ~70 minutes
- Intentionally slow to protect account from bans

### Image Handling

- Upload during campaign composition, stored on local disk (`./uploads/`)
- Sent as WhatsApp image message with text + links as the caption
- Max 16MB, supports JPEG/PNG/WebP

## Key Risks

1. **Account banning:** WhatsApp prohibits unofficial clients and bulk messaging. ~2M accounts banned/month. Safe limit is ~200 msgs/day with established accounts. Use a number you can afford to lose.
2. **Baileys breakage:** WhatsApp protocol changes can temporarily break Baileys. Community usually patches within days.
3. **Session drops:** Baileys sessions can disconnect. Auto-pause campaigns on disconnect, require manual QR re-scan.
