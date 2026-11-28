import { ArrowRight, Database, Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useSession } from "../app/session";
import {
  Badge,
  Button,
  Eyebrow,
  Field,
  KoshLogoMark,
  TerminalCard,
  TextInput,
} from "../components/kit";
import { api, ApiError } from "../lib/api";

function IsometricIcon({ kind }: { kind: "cube" | "stairs" | "layers" }) {
  if (kind === "cube") {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="size-12" aria-hidden>
        <polygon
          points="32,6 56,20 32,34 8,20"
          strokeWidth="1.5"
          style={{ stroke: "var(--color-lime)", fill: "color-mix(in srgb, var(--color-lime) 14%, transparent)" }}
        />
        <polygon
          points="8,20 32,34 32,58 8,44"
          strokeWidth="1.5"
          style={{ stroke: "var(--color-signal)", fill: "color-mix(in srgb, var(--color-emerald) 18%, transparent)" }}
        />
        <polygon
          points="56,20 32,34 32,58 56,44"
          strokeWidth="1.5"
          style={{ stroke: "var(--color-emerald)", fill: "color-mix(in srgb, var(--color-emerald-deep) 24%, transparent)" }}
        />
      </svg>
    );
  }
  if (kind === "stairs") {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="size-12" aria-hidden>
        <rect x="10" y="38" width="14" height="16" style={{ fill: "var(--color-emerald-deep)" }} />
        <rect x="25" y="26" width="14" height="28" style={{ fill: "var(--color-emerald)" }} />
        <rect x="40" y="12" width="14" height="42" style={{ fill: "var(--color-lime)" }} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" fill="none" className="size-12" aria-hidden>
      <polygon points="32,10 56,22 32,34 8,22" style={{ fill: "var(--color-lime)" }} />
      <polyline
        points="8,33 32,45 56,33"
        strokeWidth="2.5"
        style={{ stroke: "var(--color-signal)" }}
      />
      <polyline
        points="8,44 32,56 56,44"
        strokeWidth="2.5"
        style={{ stroke: "var(--color-emerald)" }}
      />
    </svg>
  );
}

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
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-void text-t2">
      {/* Subtle phosphor oscilloscope grid and green cube halo */}
      <div className="terminal-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden />
      <div
        className="phosphor-bloom pointer-events-none absolute -top-28 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-pill blur-3xl"
        aria-hidden
      />

      {/* Minimal Modal/Sandclock top bar */}
      <header className="relative z-10 border-b border-divider bg-raise/75 backdrop-blur-[10px]">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <KoshLogoMark className="size-7" />
            <span className="display text-xl font-medium text-t1">
              {authConfig?.app_name || "Kosh"}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="mono hidden text-[11px] uppercase tracking-[0.06em] text-deep-fern sm:inline">
              Vertex AI ADC · SQLite Litestream
            </span>
            <Badge tone="info">
              <Lock className="size-3 text-signal" /> Private Vault
            </Badge>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div
          className={
            showLanding
              ? "grid items-center gap-12 lg:grid-cols-[1.2fr_0.9fr]"
              : "mx-auto w-full max-w-md"
          }
        >
          {showLanding && (
            <div className="space-y-8 animate-fade-up">
              <div className="space-y-4">
                <Eyebrow>Self-Hosted Personal Wealth Terminal</Eyebrow>
                <h1 className="display-hero text-[40px] sm:text-[56px]">
                  <span className="text-lime">Every rupee,</span>{" "}
                  <span className="text-t1">verified on one private terminal.</span>
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-moss-80">
                  Drop monthly or full-year PDF, Excel, or CSV bank statements. Kosh runs a
                  balance-verified Gemini 4 LangGraph pipeline with automatic self-transfer and CRED
                  reconciliation across your banks, FDs, RDs, Gold, Chits, and EPF.
                </p>
              </div>

              {/* Supported institution strip (Modal/Sandclock muted proof row) */}
              <div className="border-y border-divider py-4">
                <div className="mono flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] uppercase tracking-[0.08em] text-deep-fern">
                  <span>HDFC</span>
                  <span>KOTAK 811</span>
                  <span>SBI</span>
                  <span>CRED</span>
                  <span>PHONEPE</span>
                  <span>FD / RD</span>
                  <span>24K GOLD</span>
                  <span>CHITS &amp; EPF</span>
                </div>
              </div>

              {/* Modal 3-column Workload Cards */}
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  {
                    icon: "cube" as const,
                    title: "Gemini 4 OCR",
                    desc: "Argon vision + Neon balance self-healing via Google ADC",
                  },
                  {
                    icon: "stairs" as const,
                    title: "Unified Net Worth",
                    desc: "Savings, cards, FDs, RDs, SIPs, EPF, Gold & Chits",
                  },
                  {
                    icon: "layers" as const,
                    title: "Zero-Cost Cloud",
                    desc: "Single Cloud Run container + SQLite replicated to GCS",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="t-ui rounded-card border border-line bg-card p-5 hover:border-circuit"
                  >
                    <div className="mb-4 animate-cube-drift">
                      <IsometricIcon kind={item.icon} />
                    </div>
                    <h3 className="display text-[17px] font-normal text-t1">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-t2">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Right: Vault Access Terminal Card + Sandclock Security Tiles */}
          <div className="space-y-4 animate-fade-up">
            <TerminalCard
              title={isLocal ? "vault://local.auth" : "vault://google.oidc"}
              status={<Badge tone="mint">LIVE</Badge>}
            >
              <div className="mb-6">
                <Eyebrow className="mb-1.5">
                  {isLocal
                    ? needsSetup
                      ? "First-Run Initialization"
                      : "Owner Authentication"
                    : "Restricted SSO Access"}
                </Eyebrow>
                <h2 className="display text-2xl font-medium text-t1">
                  {isLocal
                    ? needsSetup
                      ? "Initialize your vault"
                      : "Unlock Kosh terminal"
                    : "Sign in to your vault"}
                </h2>
                <p className="mt-1 text-xs text-t2">
                  {isLocal
                    ? "Credentials are hashed locally with Argon2id inside your SQLite vault."
                    : "Restricted to allowlisted Google accounts configured on this instance."}
                </p>
              </div>

              {!isLocal ? (
                <div className="space-y-4">
                  <a
                    href="/api/v1/auth/google/start"
                    className="t-ui flex h-11 w-full items-center justify-center gap-2 rounded-pill bg-lime px-6 text-sm font-medium text-on-lime hover:brightness-95"
                  >
                    <span>Continue with Google</span>
                    <ArrowRight className="size-4" />
                  </a>
                  <p className="mono text-center text-[11px] text-t3">
                    OAuth 2.0 PKCE · HttpOnly SameSite=Lax session
                  </p>
                </div>
              ) : (
                <form onSubmit={submitLocal} className="space-y-4">
                  {needsSetup && (
                    <Field label="Display Name">
                      <TextInput
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Santosh Kumar"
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
                  {error && (
                    <div className="rounded-input border border-crit/40 bg-terminal-warm px-3 py-2 text-xs text-crit">
                      {error}
                    </div>
                  )}
                  <Button
                    variant="accent"
                    size="lg"
                    type="submit"
                    disabled={submitting}
                    className="w-full"
                  >
                    <span>
                      {submitting ? "Authenticating..." : needsSetup ? "Create Owner Vault" : "Unlock Vault"}
                    </span>
                    <ArrowRight className="size-4" />
                  </Button>
                </form>
              )}
            </TerminalCard>

            {/* Sandclock Security Badge Tiles (flat Carbon surface, no border, centered icon + label) */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { icon: ShieldCheck, label: "PII Scrubbed" },
                { icon: Lock, label: "RAM-Only PDF" },
                { icon: Database, label: "Your SQLite" },
              ].map(({ icon: IconComp, label }) => (
                <div
                  key={label}
                  className="flex flex-col items-center justify-center rounded-card bg-card px-3 py-4 text-center"
                >
                  <IconComp className="mb-2 size-5 text-chalk" />
                  <span className="text-[11px] font-medium tracking-[0.03em] text-t1">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
