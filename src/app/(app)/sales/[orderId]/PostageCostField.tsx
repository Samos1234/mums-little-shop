"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";

export function PostageCostField({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="text-xs text-foreground-muted underline hover:text-primary"
      >
        Enter it myself
      </button>
    );
  }

  async function handleSave() {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) {
      setError("Enter a valid amount");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/postage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cost: amount }),
      });
      if (!res.ok) {
        setError("Couldn't save — try again");
        return;
      }
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-2 flex items-center gap-2">
      <span className="text-foreground-muted">$</span>
      <input
        type="number"
        min="0"
        step="0.01"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="0.00"
        className="w-24 rounded-md border border-card-border px-2 py-1 text-sm focus:outline-2 focus:outline-primary"
        autoFocus
      />
      <Button onClick={handleSave} disabled={saving} className="px-2 py-1 text-xs">
        Save
      </Button>
      {error ? <span className="text-xs text-danger">{error}</span> : null}
    </div>
  );
}
