import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export default function ContactPage() {
  return <LegalPage title="Contact">
    <p>Need help?</p>
    <section><p>You can contact SPMCoach for:</p><ul className="mt-2"><li>account or login problems</li><li>technical issues</li><li>privacy or data requests</li><li>feedback or suggestions</li><li>problems with questions or explanations</li></ul></section>
    <p>For question-specific issues, please use the existing <strong>Report a problem</strong> feature where available.</p>
    <section><h2>General support</h2><p className="mt-2"><Link className="font-semibold text-primary" href="mailto:support@spmcoach.com">support@spmcoach.com</Link></p></section>
    <section><h2>Privacy requests</h2><p className="mt-2"><Link className="font-semibold text-primary" href="mailto:privacy@spmcoach.com">privacy@spmcoach.com</Link></p></section>
  </LegalPage>;
}
