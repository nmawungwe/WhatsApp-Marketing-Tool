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
import { api, type CampaignContact, type CampaignDetails } from "@/lib/api";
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
    mutationFn: () => api.resumeCampaign(id!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaign", id] }),
  });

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

  const campaign: CampaignDetails = data.campaign;
  const progress =
    campaign.totalContacts > 0
      ? (campaign.sentCount / campaign.totalContacts) * 100
      : 0;

  const statusCounts = campaign.campaignContacts.reduce(
    (acc: Record<string, number>, cc: CampaignContact) => {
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
                {status}: {count}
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
              {campaign.campaignContacts.map((cc: CampaignContact) => (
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
