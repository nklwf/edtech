import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" updated="29 September 2026">
    <p>SPMCoach helps students practise SPM questions, track progress, and identify areas for improvement.</p>
    <section><h2>Information we collect</h2><p className="mt-2">We may collect:</p><ul className="mt-2"><li>your email address and display name</li><li>your practice and mock-exam history</li><li>your answers, scores, chapter performance, and question reports</li><li>basic technical information needed to operate and secure the service</li></ul></section>
    <section><h2>How we use your information</h2><p className="mt-2">We use this information to:</p><ul className="mt-2"><li>create and manage your account</li><li>save your progress across devices</li><li>calculate progress, strengths, weaknesses, and practice recommendations</li><li>investigate reported question or technical issues</li><li>maintain and improve SPMCoach</li></ul></section>
    <section><h2>Service providers</h2><p className="mt-2">SPMCoach uses third-party providers including:</p><ul className="mt-2"><li>Supabase for authentication and database services</li><li>Vercel for website hosting</li><li>Resend for account and password-related emails</li></ul><p className="mt-2">These providers may process data in other countries as part of providing their services.</p></section>
    <section><h2>Data retention and deletion</h2><p className="mt-2">We keep your account and progress data while your account remains active.</p><p className="mt-2">You may request deletion of your account and associated data at any time.</p></section>
    <section><h2>Your rights</h2><p className="mt-2">You may contact us to request access to, correction of, or deletion of your personal information.</p></section>
    <section><h2>Students and personal information</h2><p className="mt-2">SPMCoach is designed for students, including school-age users.</p><p className="mt-2">Please avoid sharing unnecessary personal information through question reports or support messages.</p></section>
    <section><h2>Contact</h2><p className="mt-2">For privacy questions or requests:</p><p className="mt-2"><Link className="font-semibold text-primary" href="mailto:privacy@spmcoach.com">privacy@spmcoach.com</Link></p></section>
  </LegalPage>;
}
