import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export default function TermsPage() {
  return <LegalPage title="Terms of Use" updated="29 September 2026">
    <p>By using SPMCoach, you agree to these terms.</p>
    <section><h2>Educational use</h2><p className="mt-2">SPMCoach is an independent educational practice platform.</p><p className="mt-2">It is not affiliated with or endorsed by the Malaysian Ministry of Education or examination authorities.</p><p className="mt-2">SPMCoach provides practice questions, marking, explanations, progress tracking, and revision tools.</p><p className="mt-2">We aim to keep content accurate, but mistakes may occur.</p><p className="mt-2">Using SPMCoach does not guarantee any particular examination result or grade.</p></section>
    <section><h2>Your account</h2><p className="mt-2">You are responsible for keeping your login details secure and for activity carried out through your account.</p></section>
    <section><h2>Acceptable use</h2><p className="mt-2">You must not:</p><ul className="mt-2"><li>misuse or interfere with the service</li><li>attempt to access another user&apos;s data</li><li>submit spam or abusive content</li><li>scrape or copy the service at scale without permission</li><li>attempt to bypass security measures</li></ul></section>
    <section><h2>Content</h2><p className="mt-2">SPMCoach software, branding, explanations, generated content, and other original materials remain the property of SPMCoach or their respective owners.</p></section>
    <section><h2>Changes and availability</h2><p className="mt-2">We may update, change, or remove features or content as the service develops.</p><p className="mt-2">We cannot guarantee uninterrupted availability.</p></section>
    <section><h2>Account restrictions</h2><p className="mt-2">We may suspend or remove accounts that seriously misuse the service.</p></section>
    <section><h2>Contact</h2><p className="mt-2">Questions about these terms can be sent to:</p><p className="mt-2"><Link className="font-semibold text-primary" href="mailto:support@spmcoach.com">support@spmcoach.com</Link></p></section>
  </LegalPage>;
}
