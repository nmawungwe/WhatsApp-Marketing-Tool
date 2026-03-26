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
  getHealth: () =>
    request<{ status: string; dailyMessageCount: number }>("/health"),
};
