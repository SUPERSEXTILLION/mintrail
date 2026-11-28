import { Download, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  PageHeader,
  Select,
  Skeleton,
  Switch,
  TerminalCard,
  TextInput,
} from "../components/kit";
import { api } from "../lib/api";
import type { AiCostsData, LlmProviderId, MerchantRuleItem, UserSettingsData } from "../lib/types";

const PROVIDER_OPTIONS: { value: LlmProviderId; label: string }[] = [
  { value: "auto", label: "Auto-Detect Configured Provider" },
  { value: "vertex_ai", label: "Google Vertex AI (ADC)" },
  { value: "google_genai", label: "Google AI Studio (Gemini API Key)" },
  { value: "openai", label: "OpenAI (GPT-4o / GPT-5)" },
  { value: "anthropic", label: "Anthropic (Claude)" },
  { value: "ollama", label: "Ollama (Local Models)" },
  { value: "openai_compatible", label: "OpenAI-Compatible Gateway (LM Studio / vLLM / OpenRouter)" },
  { value: "none", label: "Offline Mode (No AI, Rules Only)" },
];

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettingsData | null>(null);
  const [costs, setCosts] = useState<AiCostsData | null>(null);
  const [rules, setRules] = useState<MerchantRuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, cRes, rRes] = await Promise.all([
        api<UserSettingsData>("/api/v1/settings"),
        api<AiCostsData>("/api/v1/settings/ai-costs"),
        api<{ items: MerchantRuleItem[] }>("/api/v1/rules"),
      ]);
      setSettings(sRes);
      setCosts(cRes);
      setRules(rRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const updated = await api<UserSettingsData>("/api/v1/settings", {
        method: "PATCH",
        body: {
          default_currency: settings.default_currency,
          fy_start_month: settings.fy_start_month,
          auto_purge_files: settings.auto_purge_files,
          cash_withdrawal_as_expense: settings.cash_withdrawal_as_expense,
          llm_provider: settings.llm_provider,
          llm_base_url: settings.llm_base_url,
          models: settings.models,
        },
      });
      setSettings(updated);
      setSavedMsg("Configuration saved.");
    } finally {
      setSaving(false);
    }
  };

  const deleteRule = async (id: number) => {
    await api(`/api/v1/rules/${id}`, { method: "DELETE" });
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="System Configuration · Preferences"
        title="Settings & AI Telemetry"
        subtitle="Configure AI model routing, privacy retention, deterministic merchant rules, and vault backups"
        actions={
          <a
            href="/api/v1/settings/backup.json"
            className="t-ui inline-flex h-9 items-center gap-2 rounded-button border border-t1/70 bg-ground px-4 text-xs font-medium text-t1 hover:border-t1 hover:bg-raise"
          >
            <Download className="size-3.5" />
            <span>Download JSON Backup</span>
          </a>
        }
      />

      {error ? (
        <ErrorState message={error} retry={() => void load()} />
      ) : loading || !settings ? (
        <Skeleton className="h-72" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            eyebrow="Universal LangGraph LLM Gateway"
            title="AI Provider & Model Routing"
            action={
              <Badge tone={settings.ai_configured ? "mint" : "med"}>
                {settings.ai_configured ? `Active: ${settings.active_provider}` : "Offline / Rules Only"}
              </Badge>
            }
          >
            <form onSubmit={saveSettings} className="space-y-5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field label="AI Provider">
                  <Select
                    ariaLabel="AI Provider"
                    value={settings.llm_provider}
                    onValueChange={(val) => {
                      const nextProv = val as LlmProviderId;
                      const preset = settings.provider_presets?.[nextProv];
                      setSettings({
                        ...settings,
                        llm_provider: nextProv,
                        models: preset ? { ...preset } : settings.models,
                      });
                    }}
                    options={PROVIDER_OPTIONS}
                  />
                </Field>
                <Field label="Gateway / Ollama Base URL (optional)">
                  <TextInput
                    className="mono"
                    placeholder="http://localhost:11434 or https://openrouter.ai/api/v1"
                    value={settings.llm_base_url}
                    onChange={(e) => setSettings({ ...settings, llm_base_url: e.target.value })}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field label="Fast Chat & Tagger">
                  <TextInput
                    className="mono"
                    value={settings.models.fast}
                    onChange={(e) =>
                      setSettings({ ...settings, models: { ...settings.models, fast: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Vision OCR">
                  <TextInput
                    className="mono"
                    value={settings.models.vision}
                    onChange={(e) =>
                      setSettings({ ...settings, models: { ...settings.models, vision: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Reconciler">
                  <TextInput
                    className="mono"
                    value={settings.models.reconciler}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        models: { ...settings.models, reconciler: e.target.value },
                      })
                    }
                  />
                </Field>
                <Field label="Self-Heal Extraction">
                  <TextInput
                    className="mono"
                    value={settings.models.advisor}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        models: { ...settings.models, advisor: e.target.value },
                      })
                    }
                  />
                </Field>
              </div>
              <p className="mono text-[11px] text-t3">
                Tip: Mix any provider per tier using provider:model syntax (e.g. ollama:qwen3:8b,
                openai:gpt-4o, anthropic:claude-sonnet-4-5, vertex_ai:gemini-4-argon).
              </p>

              <div className="space-y-4 border-t border-divider pt-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-t1">Auto-purge raw uploaded statements</div>
                    <div className="mt-0.5 text-[11px] text-t3">
                      Delete source PDF/Excel immediately after balance-verified import
                    </div>
                  </div>
                  <Switch
                    ariaLabel="Auto-purge raw files"
                    checked={settings.auto_purge_files}
                    onCheckedChange={(v) => setSettings({ ...settings, auto_purge_files: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-t1">
                      Count ATM withdrawals directly as cash spend
                    </div>
                    <div className="mt-0.5 text-[11px] text-t3">
                      Default routes ATM withdrawals to Cash Wallet as an internal transfer
                    </div>
                  </div>
                  <Switch
                    ariaLabel="Count ATM as expense"
                    checked={settings.cash_withdrawal_as_expense}
                    onCheckedChange={(v) => setSettings({ ...settings, cash_withdrawal_as_expense: v })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-divider pt-4">
                <span className="mono text-xs text-signal">{savedMsg || ""}</span>
                <Button variant="primary" type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Configuration"}
                </Button>
              </div>
            </form>
          </Card>

          <TerminalCard
            title="telemetry://ai.costs"
            status={<Badge tone="info">{costs?.import_count ?? 0} imports</Badge>}
          >
            {costs && (
              <div className="space-y-5">
                <div className="rounded-card border border-signal bg-card p-5">
                  <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-ash">
                    Cumulative estimated API spend
                  </div>
                  <div className="display mt-2 text-4xl font-medium text-chalk tabular-nums">
                    ${costs.total_estimated_cost_usd.toFixed(4)}
                  </div>
                  <div className="mono mt-1.5 text-[11px] text-t3">
                    provider={settings.active_provider}
                    {settings.gcp_project_id ? ` · project=${settings.gcp_project_id}` : ""}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="mono text-[11px] uppercase tracking-[0.06em] text-moss-70">
                    Token Breakdown by Model
                  </div>
                  {Object.entries(costs.by_model).length === 0 ? (
                    <p className="mono text-xs text-t3">// no token usage recorded yet</p>
                  ) : (
                    Object.entries(costs.by_model).map(([modelId, u]) => (
                      <div
                        key={modelId}
                        className="mono flex items-center justify-between rounded-input border border-line bg-abyss px-3.5 py-2.5 text-xs"
                      >
                        <span className="text-lime">{modelId}</span>
                        <span className="text-t2">
                          {u.input_tokens.toLocaleString()} in · {u.output_tokens.toLocaleString()} out
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </TerminalCard>

          <Card
            eyebrow="Zero-Token Local Engine"
            title="Saved Merchant Rules"
            subtitle="Executed deterministically locally with zero AI tokens"
            className="lg:col-span-2"
          >
            {rules.length === 0 ? (
              <p className="py-4 text-xs text-t3">
                No rules yet. Tag items in Needs Review to create rules automatically.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {rules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="mint">{r.match_field}</Badge>
                      <Badge tone="info">{r.match_type}</Badge>
                      <span className="mono font-medium text-t1">{r.pattern}</span>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => void deleteRule(r.id)}>
                      <Trash2 className="size-3.5 text-crit" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
