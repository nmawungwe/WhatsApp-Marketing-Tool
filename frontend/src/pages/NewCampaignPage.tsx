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
import { api, type Contact } from "@/lib/api";
import { Send, ImagePlus, X } from "lucide-react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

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
  const debouncedSearch = useDebouncedValue(search, 250);

  const { data: contactsData } = useQuery({
    queryKey: ["contacts", debouncedSearch],
    queryFn: () => api.getContacts(debouncedSearch || undefined),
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
      await api.sendCampaign(data.campaign.id);
      navigate(`/campaigns/${data.campaign.id}`);
    },
    onError: (err: Error) => alert(err.message),
  });

  const contacts = contactsData?.contacts ?? [];
  const selectedContacts = contacts.filter((contact) => selectedIds.has(contact.id));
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
      setSelectedIds(new Set(contacts.map((contact) => contact.id)));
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
                  {contacts.map((contact: Contact) => (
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
