import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SignOutButton } from "./SignOutButton";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="border-b border-card-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-8">
            <div>
              <p className="text-lg font-semibold text-primary leading-tight">
                Mum&apos;s Little Shop
              </p>
              <p className="text-xs text-foreground-muted leading-tight">
                Your personal selling helper.
              </p>
            </div>
            <nav className="hidden items-center gap-5 text-sm font-medium text-foreground-muted sm:flex">
              <Link href="/dashboard" className="hover:text-primary">
                Dashboard
              </Link>
              <Link href="/sales" className="hover:text-primary">
                Sales
              </Link>
              <Link href="/settings" className="hover:text-primary">
                Settings
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-foreground-muted sm:inline">{user.name}</span>
            <SignOutButton />
          </div>
        </div>
        <nav className="flex items-center gap-5 overflow-x-auto px-4 pb-3 text-sm font-medium text-foreground-muted sm:hidden">
          <Link href="/dashboard" className="hover:text-primary">
            Dashboard
          </Link>
          <Link href="/sales" className="hover:text-primary">
            Sales
          </Link>
          <Link href="/settings" className="hover:text-primary">
            Settings
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
