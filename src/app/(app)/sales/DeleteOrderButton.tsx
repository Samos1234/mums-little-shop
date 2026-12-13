"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DeleteOrderButton({ orderId, itemLabel }: { orderId: string; itemLabel: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!confirm(`Remove "${itemLabel}" from your sales? This won't affect anything on eBay.`)) return;
    setDeleting(true);
    try {
      await fetch(`/api/orders/${orderId}`, { method: "DELETE" });
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <button
      onClick={handleDelete}
      disabled={deleting}
      title="Remove this sale"
      aria-label="Remove this sale"
      className="text-foreground-muted hover:text-danger disabled:opacity-50"
    >
      ✕
    </button>
  );
}
