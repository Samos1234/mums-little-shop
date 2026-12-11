import { Suspense } from "react";
import { Card } from "@/components/Card";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold text-primary">Mum&apos;s Little Shop</h1>
          <p className="mt-1 text-sm text-foreground-muted">Your personal selling helper.</p>
        </div>
        <Card className="p-6">
          <Suspense>
            <LoginForm />
          </Suspense>
        </Card>
      </div>
    </main>
  );
}
