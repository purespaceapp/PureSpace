
"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function OfficeClientLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/office-client-auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(
          result.error || "No fue posible iniciar sesión."
        );
        return;
      }

      router.push("/office-client");
      router.refresh();
    } catch {
      setError(
        "No pudimos conectar con el servidor. Inténtalo nuevamente."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F8FA] flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#172B4D] text-white text-xl font-bold mb-5">
            P
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-[#172B4D]">
            PURESPACE
          </h1>

          <p className="text-sm tracking-[0.18em] text-gray-500 mt-2">
            OFFICE CLEANING
          </p>
        </div>

        <section className="bg-white border border-gray-200 rounded-2xl shadow-sm p-8">
          <div className="mb-8">
            <h2 className="text-2xl font-semibold text-gray-900">
              Welcome back
            </h2>

            <p className="text-sm text-gray-500 mt-2">
              Sign in to access your Office Cleaning portal.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Email address
              </label>

              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-[#172B4D] focus:ring-2 focus:ring-[#172B4D]/10"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-[#172B4D] focus:ring-2 focus:ring-[#172B4D]/10"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#172B4D] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[#223D68] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="text-center text-xs text-gray-400 mt-8">
            Secure access · PURESPACE Office Cleaning
          </p>
        </section>

        <p className="text-center text-xs text-gray-400 mt-6">
          © {new Date().getFullYear()} PURESPACE. All rights reserved.
        </p>
      </div>
    </main>
  );
}
