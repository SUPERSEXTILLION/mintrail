import { ArrowRight, Lock, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { useState } from "react";
import { api, ApiError } from "../lib/api";
import { Badge, Button, Field, TextInput } from "../components/kit";
import { useSession } from "../app/session";

export default function LandingSignIn() {
  const { authConfig, reload } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isLocal = authConfig?.auth_mode === "local";
  const needsSetup = Boolean(authConfig?.needs_setup);
  const showLanding = authConfig?.show_public_landing ?? true;

  const submitLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = needsSetup ? "/api/v1/auth/local/setup" : "/api/v1/auth/local/login";
      await api(endpoint, {
        method: "POST",
        body: needsSetup
          ? { email, password, display_name: displayName }
          : { email, password },
      });
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-void px-4 py-12">
      {/* Kavach obsidian aurora glow */}
      <div className="beam pointer-events-none" aria-hidden />
      <div className="sunburst pointer-events-none" aria-hidden />

      <div
        className={
          showLanding
            ? "relative z-10 grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1.2fr_0.95fr]"
            : "relative z-10 w-full max-w-md"
        }
      >
        {showLanding && (
          <div className="space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-pill border border-line bg-card/80 px-3 py-1 text-xs text-t2">
              <span className="brand-mark size-3.5 rounded-sm" />
              <span>Open-Source Self-Hosted Wealth & Expense AI</span>
            </div>
            <h1 className="display text-4xl leading-[1.08] font-medium tracking-[-0.04em] text-t1 sm:text-5xl">
              Every rupee, bank, FD, and gold gram in one private console.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-t2">
              Drop monthly or full-year PDF, Excel, or CSV bank statements. Kosh runs a tiered
              Gemini 4 LangGraph pipeline with balance-checksum verification, automatic self-transfer
              and CRED reconciliation, and offline wealth tracking for FDs, RDs, Gold, Chits, and EPF.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { icon: Sparkles, title: "Gemini 4 Tiers", desc: "Hydrogen to Neon routed by task difficulty" },
                { icon: Wallet, title: "Full Net Worth", desc: "Banks, Cards, FD, RD, Gold, Chits & SIPs" },
                { icon: ShieldCheck, title: "Zero-Cost GCP", desc: "Single Cloud Run + SQLite Litestream to GCS" },
              ].map(({ icon: IconComp, title, desc }) => (
                <div key={title} className="rounded-card border border-line bg-card/85 p-3.5">
                  <IconComp className="mb-2 size-4 text-iris" />
                  <div className="display text-xs font-medium text-t1">{title}</div>
                  <p className="mt-0.5 text-[11px] text-t3">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-card border border-line bg-card/95 p-7 shadow-[var(--shadow-pop)] backdrop-blur-md">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="brand-mark size-8 rounded-lg" />
              <div>
                <h2 className="display text-lg font-medium text-t1">{authConfig?.app_name || "Kosh"}</h2>
                <p className="text-xs text-t3">
                  {isLocal
                    ? needsSetup
                      ? "Initialize your self-hosted vault"
                      : "Sign in to your local vault"
                    : "Restricted Google SSO workspace"}
                </p>
              </div>
            </div>
            <Badge tone="mint">
              <Lock className="size-3" /> Private
            </Badge>
          </div>

          {!isLocal ? (
            <div className="space-y-4">
              <a
                href="/api/v1/auth/google/start"
                className="flex h-10 w-full items-center justify-center gap-2 rounded-input bg-iris px-4 text-sm font-medium text-on-iris transition-all hover:brightness-110"
              >
                <span>Continue with Google</span>
                <ArrowRight className="size-4" />
              </a>
              <p className="text-center text-[11px] text-t3">
                Access is strictly restricted to allowlisted Google accounts configured on this
                Cloud Run instance.
              </p>
            </div>
          ) : (
            <form onSubmit={submitLocal} className="space-y-4">
              {needsSetup && (
                <Field label="Display Name">
                  <TextInput
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your Name"
                    required
                  />
                </Field>
              )}
              <Field label="Email">
                <TextInput
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </Field>
              <Field label="Password">
                <TextInput
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  minLength={8}
                  required
                />
              </Field>
              {error && <p className="text-xs text-crit">{error}</p>}
              <Button variant="primary" type="submit" disabled={submitting} className="w-full">
                {submitting ? "Working..." : needsSetup ? "Create Owner Vault" : "Sign In"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
