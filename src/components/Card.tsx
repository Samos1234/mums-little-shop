import { ReactNode } from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-card-border bg-card shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

export function StatTile({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "success" | "warning" | "danger";
}) {
  const valueTone =
    tone === "success"
      ? "text-success"
      : tone === "warning"
        ? "text-accent-amber"
        : tone === "danger"
          ? "text-danger"
          : "text-foreground";

  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-foreground-muted">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${valueTone}`}>
        {value}
      </p>
      {sub ? <p className="mt-1 text-sm text-foreground-muted">{sub}</p> : null}
    </Card>
  );
}
