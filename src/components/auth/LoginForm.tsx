"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/auth";

/** Only same-site paths are allowed as a post-login destination. */
function safeNextPath(next: string | null): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return null;
  }
  return next;
}

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const setUser = useAuthStore((s) => s.setUser);
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(
          error.message === "Invalid login credentials"
            ? "Invalid email or password. If you just signed up, please confirm your email first."
            : error.message,
        );
        return;
      }

      setUser(data.user ?? null);
      setRedirecting(true);

      // First login after confirming an email goes to onboarding.
      let destination = safeNextPath(searchParams.get("next")) ?? "/";
      try {
        const res = await fetch("/api/profile/preferences");
        if (res.ok) {
          const prefs = (await res.json()) as { onboardingCompleted?: boolean };
          if (!prefs.onboardingCompleted) destination = "/onboarding";
        }
      } catch {
        // Not worth blocking login over.
      }

      router.push(destination);
      router.refresh();
    } catch (e) {
      console.error("Unexpected error in handleSubmit:", e);
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 w-full">
      <div>
        <label htmlFor="email" className="block text-sm font-medium">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded border px-3 py-2"
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded border px-3 py-2"
        />
      </div>
      {error && <p className="text-red-600 text-sm" role="alert">{error}</p>}
      <button
        type="submit"
        disabled={loading || redirecting}
        className="w-full rounded bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {loading ? "Logging in..." : redirecting ? "Redirecting..." : "Log In"}
      </button>
      {redirecting && <span data-testid="redirecting-to-meals" className="sr-only">Redirecting...</span>}
    </form>
  );
}
