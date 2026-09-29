import { PageShell } from "@/components/page-shell";
import { AuthForm } from "@/components/auth-form";

export default function Page() {
  return <PageShell><AuthForm mode="password" /></PageShell>;
}
