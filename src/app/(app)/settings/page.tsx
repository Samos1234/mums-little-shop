import { Card } from "@/components/Card";
import { formatMelbourneDate } from "@/lib/time";
import { prisma } from "@/lib/prisma";
import { IntegrationCard } from "./IntegrationCard";
import { NotificationEmailForm } from "./NotificationEmailForm";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ ebay_connected?: string; ebay_error?: string; gmail_connected?: string; gmail_error?: string }>;
}) {
  const params = await searchParams;

  const [ebay, gmail, settings] = await Promise.all([
    prisma.integrationCredential.findUnique({ where: { provider: "EBAY" } }),
    prisma.integrationCredential.findUnique({ where: { provider: "GMAIL" } }),
    prisma.settings.findUnique({ where: { id: 1 } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-foreground">Settings</h1>

      {params.ebay_error ? (
        <Card className="border-danger bg-danger-bg p-4 text-sm text-danger">
          Couldn&apos;t connect eBay: {params.ebay_error}
        </Card>
      ) : null}
      {params.gmail_error ? (
        <Card className="border-danger bg-danger-bg p-4 text-sm text-danger">
          Couldn&apos;t connect Gmail: {params.gmail_error}
        </Card>
      ) : null}

      <Card className="flex flex-col gap-4 p-5">
        <h2 className="text-base font-semibold text-foreground">Connections</h2>
        <IntegrationCard
          provider="ebay"
          title="eBay"
          description="Automatically imports your sales, fees and shipping label costs."
          connected={Boolean(ebay)}
          connectedSince={ebay ? formatMelbourneDate(ebay.connectedAt) : null}
          lastError={ebay?.lastError ?? null}
        />
        <IntegrationCard
          provider="gmail"
          title="Gmail"
          description='Reads only the emails under the Gmail label you choose below, to pick up Australia Post postage receipts automatically. Nothing else in the mailbox is read or changed.'
          connected={Boolean(gmail)}
          connectedSince={gmail ? formatMelbourneDate(gmail.connectedAt) : null}
          lastError={gmail?.lastError ?? null}
        />
        <p className="text-xs text-foreground-muted">
          Gmail label currently watched: <code>{process.env.GMAIL_RECEIPT_LABEL ?? "AusPost Receipts"}</code>.
          Set up a Gmail filter that applies this label to Australia Post purchase receipt emails.
        </p>
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 text-base font-semibold text-foreground">Notifications</h2>
        <NotificationEmailForm initialEmail={settings?.notificationEmail ?? ""} />
      </Card>

      <Card className="p-5">
        <h2 className="mb-1 text-base font-semibold text-foreground">Financial tracking</h2>
        <p className="text-sm text-foreground-muted">
          Tracking began {settings ? formatMelbourneDate(settings.financialTrackingStartDate) : "1 Dec 2026"}. Sales
          from before this date are not imported.
        </p>
      </Card>
    </div>
  );
}
