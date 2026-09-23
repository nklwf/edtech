import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function SignupPage() {
  return (
    <PageShell>
      <div className="mx-auto max-w-md">
        <Card>
          <CardHeader><CardTitle>Create account</CardTitle><p className="text-sm text-muted-foreground">Frontend-only shell. Supabase will own real authentication later.</p></CardHeader>
          <CardContent>
            <form className="space-y-4">
              <label className="block text-sm font-medium" htmlFor="name">Name</label>
              <input id="name" type="text" className="h-11 w-full rounded-md border border-input bg-card px-3" placeholder="Aina" />
              <label className="block text-sm font-medium" htmlFor="email">Email</label>
              <input id="email" type="email" className="h-11 w-full rounded-md border border-input bg-card px-3" placeholder="student@example.com" />
              <label className="block text-sm font-medium" htmlFor="password">Password</label>
              <input id="password" type="password" className="h-11 w-full rounded-md border border-input bg-card px-3" placeholder="Create a password" />
              <Button type="button" className="w-full">Sign up</Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">Already have an account? <Link className="font-semibold text-primary" href="/login">Log in</Link></p>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
