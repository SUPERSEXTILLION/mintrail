import { Download, Eye, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSession } from "../app/session";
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
import { SUPPORTED_CURRENCIES } from "../lib/format";
import type {
  AiCostsData,
  CategoryItem,
  FxRatesData,
  LlmProviderId,
  MerchantRuleItem,
  RulePreviewResult,
  UserSettingsData,
} from "../lib/types";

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

const MONTH_OPTIONS = [
  { value: "1", label: "January (Calendar Year)" },
  { value: "4", label: "April (India / UK FY)" },
  { value: "7", label: "July (Australia FY)" },
  { value: "10", label: "October (US Federal FY)" },
];

export default function SettingsPage() {
  const { reload: reloadSession } = useSession();
  const [settings, setSettings] = useState<UserSettingsData | null>(null);
  const [costs, setCosts] = useState<AiCostsData | null>(null);
  const [rules, setRules] = useState<MerchantRuleItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [fxData, setFxData] = useState<FxRatesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Backup restore
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreBanner, setRestoreBanner] = useState<string | null>(null);

  // FX live refresh
  const [fxRefreshing, setFxRefreshing] = useState(false);
  const [fxMessage, setFxMessage] = useState<string | null>(null);

  // Rule Builder
  const [ruleField, setRuleField] = useState<"merchant_clean" | "raw_narration" | "upi_remark">("merchant_clean");
  const [ruleType, setRuleType] = useState<"contains" | "exact" | "regex">("contains");
  const [rulePattern, setRulePattern] = useState("");
  const [ruleCategoryId, setRuleCategoryId] = useState("");
  const [rulePriority, setRulePriority] = useState("100");
  const [rulePreview, setRulePreview] = useState<RulePreviewResult | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [ruleBusy, setRuleBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, cRes, rRes, catRes, fxRes] = await Promise.all([
        api<UserSettingsData>("/api/v1/settings"),
        api<AiCostsData>("/api/v1/settings/ai-costs"),
        api<{ items: MerchantRuleItem[] }>("/api/v1/rules"),
        api<{ items: CategoryItem[] }>("/api/v1/categories"),
        api<FxRatesData>("/api/v1/settings/fx-rates"),
      ]);
      setSettings(sRes);
      setCosts(cRes);
      setRules(rRes.items);
      setCategories(catRes.items);
      setFxData(fxRes);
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
      const nextFx = await api<FxRatesData>("/api/v1/settings/fx-rates");
      setFxData(nextFx);
      await reloadSession();
      setSavedMsg("Configuration saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setRestoring(true);
    setRestoreBanner(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api<{
        ok: boolean;
        restored: {
          accounts: number;
          categories: number;
          rules: number;
          transactions: number;
          portfolio_valuations: number;
        };
      }>("/api/v1/settings/restore.json", {
        method: "POST",
        body: parsed,
      });
      const r = res.restored;
      setRestoreBanner(
        `Restored ${r.accounts} accounts, ${r.categories} categories, ${r.rules} rules, and ${r.transactions} transactions.`,
      );
      await load();
    } catch (err) {
      setRestoreBanner(
        `Restore failed: ${err instanceof Error ? err.message : "Invalid backup JSON file"}`,
      );
    } finally {
      setRestoring(false);
    }
  };

  const refreshLiveFx = async () => {
    setFxRefreshing(true);
    setFxMessage(null);
    try {
      const refreshed = await api<FxRatesData>("/api/v1/settings/fx-rates/refresh", {
        method: "POST",
      });
      setFxData(refreshed);
      setFxMessage("Live ECB/Frankfurter FX rates updated.");
    } catch (err) {
      setFxMessage(err instanceof Error ? err.message : "Live FX refresh failed");
    } finally {
      setFxRefreshing(false);
    }
  };

  const previewRule = async () => {
    if (!rulePattern.trim()) return;
    setRuleError(null);
    setRuleBusy(true);
    try {
      const res = await api<RulePreviewResult>("/api/v1/rules/preview", {
        method: "POST",
        body: {
          match_field: ruleField,
          match_type: ruleType,
          pattern: rulePattern.trim(),
        },
      });
      setRulePreview(res);
    } catch (err) {
      setRulePreview(null);
      setRuleError(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setRuleBusy(false);
    }
  };

  const addRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rulePattern.trim()) return;
    setRuleError(null);
    setRuleBusy(true);
    try {
      const created = await api<MerchantRuleItem & { updated_transactions?: number }>("/api/v1/rules", {
        method: "POST",
        body: {
          match_field: ruleField,
          match_type: ruleType,
          pattern: rulePattern.trim(),
          category_id: ruleCategoryId ? Number(ruleCategoryId) : null,
          priority: Math.max(1, Math.min(1000, Number(rulePriority) || 100)),
          apply_retroactive: true,
        },
      });
      setRules((prev) => [...prev, created]);
      setRulePattern("");
      setRulePreview(null);
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : "Failed to save rule");
    } finally {
      setRuleBusy(false);
    }
  };

  const deleteRule = async (id: number) => {
    await api(`/api/v1/rules/${id}`, { method: "DELETE" });
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="System Configuration · Preferences"
        title="Settings & AI Telemetry"
        subtitle="Configure AI model routing, multi-currency FX rates, privacy retention, deterministic rules, and vault backups"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleRestoreFile(e)}
            />
            <Button
              type="button"
              variant="engraved"
              size="md"
              disabled={restoring}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-3.5" />
              <span>{restoring ? "Restoring..." : "Restore JSON Backup"}</span>
            </Button>
            <a
              href="/api/v1/settings/backup.json"
              className="t-ui inline-flex h-9 items-center gap-2 rounded-button border border-t1/70 bg-ground px-4 text-xs font-medium text-t1 hover:border-t1 hover:bg-raise"
            >
              <Download className="size-3.5" />
              <span>Download JSON Backup</span>
            </a>
          </div>
        }
      />

      {restoreBanner && (
        <div className="mono rounded-card border border-signal bg-card px-4 py-3 text-xs text-t1">
          {restoreBanner}
        </div>
      )}

      {error ? (
        <ErrorState message={error} retry={() => void load()} />
      ) : loading || !settings ? (
        <Skeleton className="h-72" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            eyebrow="Universal LangGraph LLM Gateway"
            title="AI Provider, Currency & Privacy"
            action={
              <Badge tone={settings.ai_configured ? "mint" : "med"}>
                {settings.ai_configured ? `Active: ${settings.active_provider}` : "Offline / Rules Only"}
              </Badge>
            }
          >
            <form onSubmit={saveSettings} className="space-y-5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field label="Default Base Currency">
                  <Select
                    ariaLabel="Default base currency"
                    value={settings.default_currency}
                    onValueChange={(val) => setSettings({ ...settings, default_currency: val })}
                    options={SUPPORTED_CURRENCIES.map((c) => ({ value: c, label: c }))}
                  />
                </Field>
                <Field label="Financial Year Start">
                  <Select
                    ariaLabel="Financial year start month"
                    value={String(settings.fy_start_month)}
                    onValueChange={(val) => setSettings({ ...settings, fy_start_month: Number(val) })}
                    options={MONTH_OPTIONS}
                  />
                </Field>
              </div>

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

          <div className="space-y-6">
            <TerminalCard
              title="telemetry://ai.costs"
              status={
                <div className="flex items-center gap-1.5">
                  <Badge tone="info">{costs?.import_count ?? 0} imports</Badge>
                  <Badge tone="mint">{costs?.chat_count ?? 0} chats</Badge>
                </div>
              }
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
                      {costs.chat_cost_usd ? ` · advisor=$${costs.chat_cost_usd.toFixed(4)}` : ""}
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
              eyebrow="Multi-Currency Engine"
              title={`FX Conversion Rates (Base: ${fxData?.base_currency || settings.default_currency})`}
              subtitle="Exact Decimal USD-pivot conversion across accounts, net worth, reports, and plans"
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="engraved"
                  disabled={fxRefreshing}
                  onClick={() => void refreshLiveFx()}
                >
                  <RefreshCw className={`size-3.5 ${fxRefreshing ? "animate-spin" : ""}`} />
                  <span>{fxRefreshing ? "Refreshing..." : "Refresh Live FX"}</span>
                </Button>
              }
            >
              {fxMessage && <p className="mono mb-3 text-xs text-signal">{fxMessage}</p>}
              {fxData && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {fxData.rates.map((r) => (
                    <div
                      key={r.currency}
                      className="mono flex items-center justify-between rounded-input border border-line bg-abyss px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-medium text-t1">1 {r.currency}</div>
                        <div className="text-[10px] text-t3">{r.source}</div>
                      </div>
                      <div className="text-right text-signal">
                        {Number(r.rate_to_base).toFixed(2)} {fxData.base_currency}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card
            eyebrow="Zero-Token Local Engine"
            title="Merchant Rule Builder & Saved Rules"
            subtitle="Match on merchant, raw narration, or UPI remark with live dry-run preview before saving"
            className="lg:col-span-2"
          >
            <form onSubmit={addRule} className="mb-6 space-y-3 border-b border-divider pb-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <Field label="Match Field">
                  <Select
                    ariaLabel="Rule match field"
                    value={ruleField}
                    onValueChange={(v) => setRuleField(v as typeof ruleField)}
                    options={[
                      { value: "merchant_clean", label: "Merchant" },
                      { value: "raw_narration", label: "Raw Narration" },
                      { value: "upi_remark", label: "UPI Remark" },
                    ]}
                  />
                </Field>
                <Field label="Match Type">
                  <Select
                    ariaLabel="Rule match type"
                    value={ruleType}
                    onValueChange={(v) => setRuleType(v as typeof ruleType)}
                    options={[
                      { value: "contains", label: "Contains" },
                      { value: "exact", label: "Exact" },
                      { value: "regex", label: "Regex" },
                    ]}
                  />
                </Field>
                <Field label="Pattern">
                  <TextInput
                    className="mono"
                    value={rulePattern}
                    onChange={(e) => {
                      setRulePattern(e.target.value);
                      setRulePreview(null);
                    }}
                    placeholder="e.g. swiggy or ^uber.*"
                    required
                  />
                </Field>
                <Field label="Assign Category">
                  <Select
                    ariaLabel="Rule target category"
                    value={ruleCategoryId}
                    onValueChange={setRuleCategoryId}
                    options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
                    placeholder="Select category"
                  />
                </Field>
                <Field label="Priority">
                  <TextInput
                    type="number"
                    min={1}
                    max={1000}
                    value={rulePriority}
                    onChange={(e) => setRulePriority(e.target.value)}
                  />
                </Field>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="mono text-xs">
                  {ruleError && <span className="text-crit">{ruleError}</span>}
                  {!ruleError && rulePreview && (
                    <span className="text-signal">
                      Matched {rulePreview.matched_count} existing transaction
                      {rulePreview.matched_count === 1 ? "" : "s"}
                      {rulePreview.sample_merchants.length > 0
                        ? ` (${rulePreview.sample_merchants.join(", ")})`
                        : ""}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="engraved"
                    disabled={ruleBusy || !rulePattern.trim()}
                    onClick={() => void previewRule()}
                  >
                    <Eye className="size-3.5" />
                    <span>Preview Matches</span>
                  </Button>
                  <Button type="submit" size="sm" variant="primary" disabled={ruleBusy || !rulePattern.trim()}>
                    <Plus className="size-3.5" />
                    <span>Save &amp; Apply Rule</span>
                  </Button>
                </div>
              </div>
            </form>

            {rules.length === 0 ? (
              <p className="py-4 text-xs text-t3">
                No rules yet. Build a rule above or tag items in Needs Review to create rules automatically.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {rules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="mint">{r.match_field}</Badge>
                      <Badge tone="info">{r.match_type}</Badge>
                      <span className="mono font-medium text-t1">{r.pattern}</span>
                      {r.category_id && catNameById.has(r.category_id) && (
                        <Badge tone="violet">{catNameById.get(r.category_id)}</Badge>
                      )}
                      <span className="mono text-[11px] text-t3">p={r.priority}</span>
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
