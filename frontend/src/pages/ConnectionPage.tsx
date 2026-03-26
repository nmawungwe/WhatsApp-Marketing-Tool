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
