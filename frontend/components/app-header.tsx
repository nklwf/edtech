"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./auth-provider";
import { getSupabase } from "@/lib/supabase/client";
import Link from "next/link";
import { BookOpen, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";

const navItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/practice", label: "Practice" },
  { href: "/mock", label: "Mock Exam" },
];

export function AppHeader() {
  const { user } = useAuth();
  const router = useRouter();
  const [error, setError] = useState("");
  async function logout() {
    const { error } = await getSupabase().auth.signOut({ scope: "local" });
    if (error) { setError(error.message); return; }
    router.push("/"); router.refresh();
  }
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 font-semibold text-foreground">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>SPMCoach</span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {user && !user.is_anonymous ? <><Button asChild variant="ghost" size="sm"><Link href="/settings">Settings</Link></Button><Button variant="ghost" size="sm" onClick={() => void logout()}>Log out</Button></> : <Button asChild variant="ghost" size="sm"><Link href="/login">Log in</Link></Button>}
          {(!user || user.is_anonymous) && <Button asChild size="sm"><Link href="/signup"><UserRound className="h-4 w-4" aria-hidden="true" />Sign up</Link></Button>}
          {error && <span role="alert">{error}</span>}
        </div>
      </div>
    </header>
  );
}
