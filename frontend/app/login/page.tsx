import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  return (
    <PageShell>
      <div className="mx-auto max-w-md">
        <Card>
          <CardHeader><CardTitle>Log in</CardTitle><p className="text-sm text-muted-foreground">Placeholder form for future Supabase Auth.</p></CardHeader>
          <CardContent>
            <form className="space-y-4">
              <label className="block text-sm font-medium" htmlFor="email">Email</label>
              <input id="email" type="email" className="h-11 w-full rounded-md border border-input bg-card px-3" placeholder="student@example.com" />
              <label className="block text-sm font-medium" htmlFor="password">Password</label>
              <input id="password" type="password" className="h-11 w-full rounded-md border border-input bg-card px-3" placeholder="Your password" />
              <Button type="button" className="w-full">Log in</Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">New here? <Link className="font-semibold text-primary" href="/signup">Create an account</Link></p>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
