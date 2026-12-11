"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";

export function NotificationEmailForm({ initialEmail }: { initialEmail: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationEmail: email }),
      });
      setMessage(res.ok ? "Saved." : "Couldn't save — check the email address.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="flex items-end gap-3">
      <div className="flex-1">
        <label className="block text-sm font-medium text-foreground">Daily summary email goes to</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full max-w-sm rounded-lg border border-card-border px-3 py-2 text-sm focus:outline-2 focus:outline-primary"
        />
      </div>
      <Button type="submit" disabled={saving}>
        Save
      </Button>
      {message ? <span className="text-sm text-foreground-muted">{message}</span> : null}
    </form>
  );
}
