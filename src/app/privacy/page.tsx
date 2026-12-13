import { Card } from "@/components/Card";

export const metadata = {
  title: "Privacy Policy — Mum's Little Shop",
};

export default function PrivacyPage() {
  return (
    <main className="flex min-h-screen flex-1 justify-center px-4 py-12">
      <div className="w-full max-w-2xl">
        <h1 className="text-2xl font-semibold text-primary">Privacy Policy</h1>
        <p className="mt-1 text-sm text-foreground-muted">Mum&apos;s Little Shop</p>

        <Card className="mt-6 p-6 space-y-4 text-sm leading-relaxed">
          <p>
            Mum&apos;s Little Shop is a private, single-user application built for one
            person&apos;s personal eBay reselling bookkeeping. It is not a public product
            and is not available for anyone else to sign up to.
          </p>

          <p>
            <strong>What it accesses, and why:</strong>
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Gmail (read-only):</strong> the app reads only the messages under a
              single Gmail label the account owner chooses (used to pick up Australia Post
              postage receipt emails). No other emails are read, modified, or sent, and
              nothing is deleted.
            </li>
            <li>
              <strong>eBay (read-only):</strong> the app reads order, fee, and postage data
              from the connected eBay seller account via eBay&apos;s own API, to calculate
              profit on each sale. It never creates listings, ships items, or issues
              refunds on eBay.
            </li>
          </ul>

          <p>
            Data retrieved this way is stored in a private database and used solely to
            show the account owner their own sales, fees, and profit. It is never sold,
            shared, or used for advertising, and is never shown to anyone other than the
            account owner.
          </p>

          <p>
            Questions about this app or its data handling can be sent to{" "}
            <a href="mailto:sammellody3@gmail.com" className="text-primary underline">
              sammellody3@gmail.com
            </a>
            .
          </p>
        </Card>
      </div>
    </main>
  );
}
