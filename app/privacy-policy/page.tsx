import type { Metadata } from "next";
import Link from "next/link";
import PrivacyPageShell, { PolicySection, PrivacyEmail } from "../components/PrivacyPageShell";

export const metadata: Metadata = {
  title: "Privacy Policy | PureSpace Cleaning",
  description: "How PureSpace Cleaning handles personal information and communications, and how to contact us about your data.",
};

export default function PrivacyPolicyPage() {
  return (
    <PrivacyPageShell title="Privacy Policy" description="PureSpace Cleaning, based in Toronto, Ontario, Canada, operates the PureSpace platform and PureSpace Communications to coordinate cleaning services with our team and clients. This notice explains how information is handled in the platform, including our WhatsApp and email reminders.">
      <PolicySection title="Information we handle">
        <ul className="list-disc space-y-2 pl-5">
          <li>Account and contact information, such as names, email addresses, telephone numbers, account roles and sign-in information.</li>
          <li>Cleaning-related records, such as assigned jobs, property addresses, service dates and times, work instructions, inventory and maintenance reports, notes and submitted photos.</li>
          <li>Business records, including invoices, payment records, expenses and receipts associated with our services.</li>
          <li>Communication preferences, recipient contact details, message content, associated schedule records, provider message IDs, timestamps and delivery or error statuses. Our messaging integration receives delivery events from WhatsApp; the delivery-status endpoint does not store incoming chat messages.</li>
          <li>Technical information, including authentication cookies and service logs needed to operate and troubleshoot the platform.</li>
        </ul>
        <p>Information may come directly from you, from our authorized office staff, from the team performing services, or from our service providers when they process requests for us.</p>
      </PolicySection>
      <PolicySection title="Why we use information">
        <p>We use information to manage accounts and access, schedule and perform cleanings, coordinate our team, communicate relevant service updates, maintain property and inventory records, administer billing and payments, investigate operational issues, prevent duplicate sends and protect the platform. We also use relevant records to meet applicable legal and accounting obligations.</p>
      </PolicySection>
      <PolicySection title="WhatsApp and email reminders">
        <p>We use the WhatsApp Business Platform to send opted-in cleaners their work schedules. We use email to send opted-in property owners cleaning reminders. These reminders are operational communications, not marketing campaigns. Office staff record the recipient&apos;s permission and can turn reminders off. WhatsApp and email providers receive the information necessary to deliver the applicable message. Delivery events help us determine whether a message was sent, delivered, read or failed when the provider supplies that information.</p>
        <p>You may withdraw your permission for optional reminders by contacting the PureSpace office at <PrivacyEmail subject="Stop PureSpace reminders" />. Tell us which channel you want to stop. This does not automatically cancel a scheduled service or delete your account.</p>
      </PolicySection>
      <PolicySection title="Who receives information">
        <p>Information is shared as necessary for the relevant services with authorized staff, assigned cleaners, clients entitled to their service records, and service providers. Our platform uses Supabase for database and file storage, Vercel for hosting, Meta/WhatsApp for WhatsApp reminders, and Google/Gmail for email reminders. OpenAI processes the conversation text submitted when the optional AI assistant is used. Please avoid entering sensitive or unnecessary personal details in the assistant.</p>
        <p>Service providers may process information outside Canada, where it may be subject to local laws. We may also disclose information where required by law or to address security or legal matters.</p>
      </PolicySection>
      <PolicySection title="Retention and safeguards">
        <p>Records are retained according to their operational, accounting, legal and security purposes. Communication history also supports delivery troubleshooting and prevention of duplicate reminders. Access to protected platform functions uses account authentication and role-based controls. The WhatsApp status endpoint verifies provider signatures. No online service can guarantee absolute security.</p>
        <p>When you request deletion, we review which information can be removed or de-identified and which records must be retained for a legitimate legal, accounting, contractual or security purpose. Please see our <Link href="/data-deletion" className="font-semibold text-[#146d75] underline underline-offset-4">Data Deletion Instructions</Link>.</p>
      </PolicySection>
      <PolicySection title="Your choices and privacy requests">
        <p>You may contact us to request access to or correction of your personal information, withdraw consent for optional reminders, request deletion, or ask about our privacy practices. We may need to verify your identity before acting on a request. Applicable legal or contractual requirements may affect what we can remove or disclose.</p>
        <p>Contact the PureSpace Cleaning office, responsible for handling privacy requests, at <PrivacyEmail subject="PureSpace privacy request" />. If you have an unresolved privacy concern, you may also contact the <a href="https://www.priv.gc.ca/en/" className="font-semibold text-[#146d75] underline underline-offset-4">Office of the Privacy Commissioner of Canada</a>.</p>
      </PolicySection>
      <PolicySection title="Changes to this notice">
        <p>We will update this notice when our information-handling practices change. The date at the top reflects the latest version of the notice.</p>
      </PolicySection>
    </PrivacyPageShell>
  );
}
