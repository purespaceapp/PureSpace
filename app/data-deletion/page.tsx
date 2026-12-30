import type { Metadata } from "next";
import Link from "next/link";
import PrivacyPageShell, { PolicySection, PrivacyEmail } from "../components/PrivacyPageShell";

export const metadata: Metadata = {
  title: "Data Deletion Instructions | PureSpace Cleaning",
  description: "Instructions for requesting deletion of personal information from PureSpace Cleaning and PureSpace Communications.",
};

export default function DataDeletionPage() {
  return (
    <PrivacyPageShell title="Data Deletion Instructions" description="You can ask PureSpace Cleaning to delete personal information associated with your PureSpace account, your service records or the PureSpace Communications WhatsApp and email reminder integration.">
      <PolicySection title="How to submit a request">
        <ol className="list-decimal space-y-3 pl-5">
          <li>Send an email to <PrivacyEmail subject="PureSpace data deletion request" /> with the subject “PureSpace data deletion request”.</li>
          <li>Provide your name and the email address or phone number associated with PureSpace so we can identify the relevant records. If your request concerns WhatsApp, identify the phone number you used for PureSpace reminders.</li>
          <li>Tell us what you want deleted, or whether you only want to stop receiving messages. Do not send passwords, PINs, payment card information or identity documents in the initial email.</li>
        </ol>
      </PolicySection>
      <PolicySection title="What happens next">
        <p>The PureSpace office will review your request, verify your identity where necessary, identify relevant information, and respond with the outcome. We will remove or de-identify eligible information where appropriate, subject to applicable legal, accounting, contractual and security obligations. If information must be retained, we will explain the relevant limitations.</p>
        <p>Deletion requests are handled by our office; submitting an email does not automatically erase records. Messages already delivered to your device or held by independent providers may require separate action in WhatsApp or your email service.</p>
      </PolicySection>
      <PolicySection title="Only want to stop reminders?">
        <p>Send a message to <PrivacyEmail subject="Stop PureSpace reminders" /> and specify WhatsApp, email or both. The office can disable optional reminders without deleting service records.</p>
      </PolicySection>
      <PolicySection title="Questions">
        <p>Read our <Link href="/privacy-policy" className="font-semibold text-[#146d75] underline underline-offset-4">Privacy Policy</Link> for more information about our use of personal information.</p>
      </PolicySection>
    </PrivacyPageShell>
  );
}
