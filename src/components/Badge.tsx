export type BadgeTone = "default" | "success" | "warning" | "danger";

const toneClasses: Record<BadgeTone, string> = {
  default: "bg-forest-100 text-foreground-muted",
  success: "bg-success-bg text-success",
  warning: "bg-accent-amber-bg text-accent-amber",
  danger: "bg-danger-bg text-danger",
};

export function Badge({
  children,
  tone = "default",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}
