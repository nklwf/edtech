import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SPMCoach",
  description: "SPM Physics Paper 1 practice for Malaysian students.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
