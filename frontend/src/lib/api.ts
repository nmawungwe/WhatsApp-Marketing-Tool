const BASE_URL = "/api";

export type ConnectionStatus = "disconnected" | "waiting-qr" | "connected" | "logged-out";
export type CampaignStatus = "draft" | "sending" | "completed" | "paused" | "failed";
export type DeliveryStatus =
  | "queued"
  | "sending"
  | "sent"
  | "delivered"
  | "read"
  | "failed";

export interface Contact {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
}

export interface CampaignContact {
  id: string;
  deliveryStatus: DeliveryStatus;
  sentAt: string | null;
  error: string | null;
  contact: Contact;
}

export interface CampaignSummary {
  id: string;
  name: string;
  messageTemplate: string;
  imagePath: string | null;
  status: CampaignStatus;
  totalContacts: number;
  sentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignDetails extends CampaignSummary {
  campaignContacts: CampaignContact[];
}

export interface SessionStatus {
  status: ConnectionStatus;
  phoneNumber?: string;
  reason?: number;
  qr?: string;
}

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
  getContacts: (search?: string) =>
    request<{ contacts: Contact[]; total: number }>(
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
  getCampaigns: () => request<{ campaigns: CampaignSummary[] }>("/campaigns"),
  getCampaign: (id: string) => request<{ campaign: CampaignDetails }>(`/campaigns/${id}`),
  createCampaign: (data: FormData) =>
    request<{ campaign: CampaignDetails }>("/campaigns", {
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
  resumeCampaign: (id: string) =>
    request<{ message: string; queued: number }>(`/campaigns/${id}/resume`, {
      method: "POST",
    }),
  getSessionStatus: () => request<SessionStatus>("/session/status"),
  getHealth: () =>
    request<{ status: string; dailyMessageCount: number }>("/health"),
};
