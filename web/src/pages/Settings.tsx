import { Download, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  PageHeader,
  Skeleton,
  Switch,
  TerminalCard,
  TextInput,
} from "../components/kit";
import { api } from "../lib/api";
import type { AiCostsData, MerchantRuleItem, UserSettingsData } from "../lib/types";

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
        eyebrow="System Configuration · Vertex AI ADC"
        title="Settings & AI Telemetry"
        subtitle="Configure Gemini 4 model routing tiers, privacy retention, deterministic merchant rules, and vault backups"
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
            eyebrow="Model Routing"
            title="Gemini 4 Tiers & Preferences"
            action={
              <Badge tone={settings.vertex_configured ? "mint" : "med"}>
                {settings.vertex_configured
                  ? `Vertex ADC (${settings.vertex_location})`
                  : "GCP Project Missing"}
              </Badge>
            }
          >
            <form onSubmit={saveSettings} className="space-y-5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field label="Fast Tagger (Hydrogen)">
                  <TextInput
                    className="mono"
                    value={settings.models.fast}
                    onChange={(e) =>
                      setSettings({ ...settings, models: { ...settings.models, fast: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Vision OCR (Argon)">
                  <TextInput
                    className="mono"
                    value={settings.models.vision}
                    onChange={(e) =>
                      setSettings({ ...settings, models: { ...settings.models, vision: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Reconciler (Carbon)">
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
                <Field label="Advisor & Self-Heal (Neon)">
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
            title="telemetry://gemini.costs"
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
                    project={settings.gcp_project_id || "unset"} · region={settings.vertex_location}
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
            subtitle="Executed deterministically before invoking Gemini 4"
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
