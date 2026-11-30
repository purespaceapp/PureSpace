
"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";

export default function OfficeCleaningManagementPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading) return;

    setMessage("");
    setLoading(true);

    try {
      const response = await fetch(
        "/api/office-cleaning-admin-auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(
          data.error || "Unable to sign in. Please check your credentials."
        );
        return;
      }

      router.push("/office-cleaning-management/dashboard");
      router.refresh();
    } catch {
      setMessage("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F4F8FC] px-5 py-10 text-[#132238]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-[430px] w-[430px] rounded-full bg-[#BFEAF0]/35 blur-3xl" />
        <div className="absolute -right-32 bottom-[-120px] h-[500px] w-[500px] rounded-full bg-[#BBD9F5]/40 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "linear-gradient(#2E7BBE 1px, transparent 1px), linear-gradient(90deg, #2E7BBE 1px, transparent 1px)",
            backgroundSize: "50px 50px",
          }}
        />
      </div>

      <div className="relative z-10 w-full max-w-[480px]">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-[#64778B] transition hover:text-[#2E7BBE]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to PureSpace
        </Link>

        <header className="mb-9 flex flex-col items-center text-center">
          <div className="mb-4 h-[68px] w-[68px] overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-slate-100">
            <Image
              src="/images/logo.jpg"
              alt="PureSpace logo"
              width={68}
              height={68}
              priority
              className="h-full w-full object-cover"
            />
          </div>

          <h1 className="text-3xl font-black tracking-tight text-[#132238]">
            PureSpace
          </h1>

          <p className="mt-2 text-[11px] font-bold uppercase tracking-[3px] text-[#6F8499]">
            Office Cleaning
          </p>
        </header>

        <section className="rounded-[28px] border border-white bg-white/90 p-7 shadow-[0_20px_60px_rgba(32,69,103,0.10)] backdrop-blur-xl sm:p-9">
          <div className="mb-7">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F2EEFC] text-[#7357C8]">
              <BriefcaseBusiness className="h-6 w-6" />
            </div>

            <p className="text-[10px] font-bold uppercase tracking-[2px] text-[#8A9AAB]">
              Management workspace
            </p>

            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#16283D]">
              Welcome back
            </h2>

            <p className="mt-2 text-sm leading-6 text-[#64778B]">
              Sign in to manage your Office Cleaning operations, clients,
              teams and services.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-semibold text-[#263B52]"
              >
                Email address
              </label>

              <div className="relative">
                <Mail className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A9AAB]" />

                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@purespace.ca"
                  className="h-[52px] w-full rounded-xl border border-[#D7E0E9] bg-white pl-11 pr-4 text-sm text-[#132238] outline-none transition placeholder:text-[#9AA9B8] focus:border-[#2E7BBE] focus:ring-4 focus:ring-[#2E7BBE]/10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-semibold text-[#263B52]"
              >
                Password
              </label>

              <div className="relative">
                <LockKeyhole className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A9AAB]" />

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="h-[52px] w-full rounded-xl border border-[#D7E0E9] bg-white pl-11 pr-12 text-sm text-[#132238] outline-none transition placeholder:text-[#9AA9B8] focus:border-[#2E7BBE] focus:ring-4 focus:ring-[#2E7BBE]/10"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#8A9AAB] transition hover:text-[#2E7BBE]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {message && (
              <div
                role="alert"
                className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm leading-5 text-red-700"
              >
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[#172D50] text-sm font-bold text-white shadow-sm transition hover:bg-[#23436F] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign in"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div className="mt-7 flex items-center justify-center gap-2 text-xs text-[#8495A8]">
            <ShieldCheck className="h-4 w-4 text-[#2E7BBE]" />
            Secure administrative access
          </div>
        </section>

        <footer className="mt-7 text-center text-xs text-[#8A9AAB]">
          © 2026 PURESPACE. All rights reserved.
        </footer>
      </div>
    </main>
  );
}
