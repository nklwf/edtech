import Link from "next/link";

const links = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Use" },
  { href: "/contact", label: "Contact" },
];

export function SiteFooter() {
  return <footer className="mb-14 border-t border-border bg-card/50 md:mb-0">
    <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
      <p>© 2026 SPMCoach</p>
      <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Legal and support">
        {links.map((link) => <Link key={link.href} href={link.href} className="hover:text-foreground">{link.label}</Link>)}
      </nav>
    </div>
  </footer>;
}
