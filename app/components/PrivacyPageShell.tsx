import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export const privacyEmail = "cleaningpurespace26@gmail.com";

export function PrivacyEmail({ subject }: {subject: string}) {
  return <a className="break-all font-semibold text-[#146d75] underline underline-offset-4" href={`mailto:${privacyEmail}?subject=${encodeURIComponent(subject)}`}>{privacyEmail}</a>;
}

export function PolicySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-slate-200 pt-6">
      <h2 className="text-xl font-bold text-[#204b70]">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPageShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#f2f7fa] px-4 py-8 text-slate-700 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-teal-600">
            <Image src="/images/logo.jpg" alt="PureSpace Cleaning logo" width={56} height={56} className="h-14 w-14 rounded-xl bg-white object-contain" />
            <span className="text-xl font-bold text-[#204b70]">PureSpace Cleaning</span>
          </Link>
          <Link href="/" className="text-sm font-semibold text-[#146d75] underline underline-offset-4">Back to PureSpace</Link>
        </header>
        <article className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-base leading-7 shadow-sm sm:p-10">
          <div className="space-y-2">
            <p className="font-semibold text-[#146d75]">PureSpace Communications</p>
            <h1 className="text-3xl font-bold tracking-tight text-[#204b70] sm:text-4xl">{title}</h1>
            <p className="text-sm text-slate-600">Last updated: December 30, 2026</p>
            <p>{description}</p>
          </div>
          {children}
        </article>
        <footer className="mt-7 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
          <span>© 2026 PureSpace Cleaning · Toronto, Ontario, Canada</span>
          <nav aria-label="Privacy information" className="flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/privacy-policy" className="underline underline-offset-4">Privacy Policy</Link>
            <Link href="/data-deletion" className="underline underline-offset-4">Data Deletion</Link>
          </nav>
        </footer>
      </div>
    </main>
  );
}
