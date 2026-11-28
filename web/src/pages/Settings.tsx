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
      setSavedMsg("Settings saved.");
    } finally {
      setSaving(false);
    }
  };

  const deleteRule = async (id: number) => {
    await api(`/api/v1/rules/${id}`, { method: "DELETE" });
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings & AI Telemetry"
        subtitle="Configure Gemini 4 model tiers, privacy retention, merchant rules, and full vault backups"
        actions={
          <a
            href="/api/v1/settings/backup.json"
            className="inline-flex h-8 items-center gap-1.5 rounded-input border border-line bg-card px-3 text-xs font-medium text-t1 hover:bg-raise"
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
        <div className="grid gap-5 lg:grid-cols-2">
          <Card
            title="Gemini 4 Model Routing & Preferences"
            action={
              <Badge tone={settings.vertex_configured ? "mint" : "med"}>
                {settings.vertex_configured
                  ? `Vertex AI ADC (${settings.vertex_location})`
                  : "GCP Project Missing"}
              </Badge>
            }
          >
            <form onSubmit={saveSettings} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Fast Tagger (Hydrogen)">
                  <TextInput
                    value={settings.models.fast}
                    onChange={(e) =>
                      setSettings({ ...settings, models: { ...settings.models, fast: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Vision OCR (Argon)">
                  <TextInput
                    value={settings.models.vision}
                    onChange={(e) =>
                      setSettings({ ...settings, models: { ...settings.models, vision: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Reconciler (Carbon)">
                  <TextInput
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

              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-t1">Auto-purge raw uploaded statements</div>
                    <div className="text-[11px] text-t3">
                      Delete source PDF/Excel from storage immediately after balance-verified import
                    </div>
                  </div>
                  <Switch
                    ariaLabel="Auto-purge raw files"
                    checked={settings.auto_purge_files}
                    onCheckedChange={(v) => setSettings({ ...settings, auto_purge_files: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-t1">Count ATM withdrawals directly as cash spend</div>
                    <div className="text-[11px] text-t3">
                      Default routes ATM withdrawals to Cash Wallet as a transfer
                    </div>
                  </div>
                  <Switch
                    ariaLabel="Count ATM as expense"
                    checked={settings.cash_withdrawal_as_expense}
                    onCheckedChange={(v) => setSettings({ ...settings, cash_withdrawal_as_expense: v })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-mint">{savedMsg || ""}</span>
                <Button variant="primary" type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Configuration"}
                </Button>
              </div>
            </form>
          </Card>

          <Card title="Gemini 4 Token & Cost Telemetry" subtitle="Estimated spend across statement imports">
            {costs && (
              <div className="space-y-4">
                <div className="rounded-card border border-line bg-void p-4">
                  <div className="text-xs text-t3">Cumulative estimated API spend ({costs.import_count} imports)</div>
                  <div className="display mt-1 text-3xl font-medium text-t1 tabular-nums">
                    ${costs.total_estimated_cost_usd.toFixed(4)}
                  </div>
                </div>
                <div className="space-y-2">
                  {Object.entries(costs.by_model).map(([modelId, u]) => (
                    <div
                      key={modelId}
                      className="flex items-center justify-between rounded-input border border-line bg-void px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-t1">{modelId}</span>
                      <span className="text-t3 tabular-nums">
                        {u.input_tokens.toLocaleString()} in · {u.output_tokens.toLocaleString()} out
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card title="Saved Merchant Rules" subtitle="Executed locally before calling Gemini 4 (0 tokens)" className="lg:col-span-2">
            {rules.length === 0 ? (
              <p className="py-4 text-xs text-t3">No rules yet. Tag items in Needs Review to create rules automatically.</p>
            ) : (
              <div className="divide-y divide-line">
                {rules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="iris">{r.match_field}</Badge>
                      <Badge tone="info">{r.match_type}</Badge>
                      <span className="font-medium text-t1">{r.pattern}</span>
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
