export type ConnectionStatus =
  | "disconnected"
  | "waiting-qr"
  | "connected"
  | "logged-out";

export interface ConnectionState {
  status: ConnectionStatus;
  phoneNumber?: string;
  reason?: number;
  qr?: string;
}

export const CONNECTION_STATE_KEY = "whatsapp:connection_state";

export const defaultConnectionState: ConnectionState = {
  status: "disconnected",
};
