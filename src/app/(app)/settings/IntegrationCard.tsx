"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import { Badge } from "@/components/Badge";

export function IntegrationCard({
  provider,
  title,
  description,
  connected,
  connectedSince,
  lastError,
}: {
  provider: "ebay" | "gmail";
  title: string;
  description: string;
  connected: boolean;
  connectedSince: string | null;
  lastError: string | null;
}) {
  const router = useRouter();
  const [disconnecting, setDisconnecting] = useState(false);

  async function handleDisconnect() {
    setDisconnecting(true);
    try {
      await fetch(`/api/integrations/${provider}/disconnect`, { method: "POST" });
      router.refresh();
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-card-border p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-medium text-foreground">{title}</h3>
        <Badge tone={connected ? "success" : "default"}>{connected ? "Connected" : "Not connected"}</Badge>
      </div>
      <p className="text-sm text-foreground-muted">{description}</p>
      {connected && connectedSince ? (
        <p className="text-xs text-foreground-muted">Connected since {connectedSince}</p>
      ) : null}
      {lastError ? <p className="text-xs text-danger">Last error: {lastError}</p> : null}
      <div>
        {connected ? (
          <Button variant="secondary" onClick={handleDisconnect} disabled={disconnecting}>
            Disconnect
          </Button>
        ) : (
          <a href={`/api/integrations/${provider}/connect`}>
            <Button>Connect {title}</Button>
          </a>
        )}
      </div>
    </div>
  );
}
