import { CheckCircle2, FileUp, Link2, ShieldCheck, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { useSession } from "../app/session";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  Select,
  Skeleton,
  Tabs,
  TerminalCard,
  TextInput,
} from "../components/kit";
import { api } from "../lib/api";
import { formatMoney } from "../lib/format";
import type { AccountItem, CategoryItem, ReviewQueueData, StatementImportItem } from "../lib/types";

export default function ImportsPage() {
  const { me } = useSession();
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [imports, setImports] = useState<StatementImportItem[]>([]);
  const [queue, setQueue] = useState<ReviewQueueData>({ merchant_groups: [], suggested_asset_links: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Upload form
  const [sourceRole, setSourceRole] = useState<"canonical_ledger" | "enrichment">("canonical_ledger");
  const [accountId, setAccountId] = useState("");
  const [pdfPassword, setPdfPassword] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [liveProgress, setLiveProgress] = useState<number | null>(null);

  // Review selection per merchant group
  const [pickedCat, setPickedCat] = useState<Record<string, string>>({});
  const [saveRuleMap, setSaveRuleMap] = useState<Record<string, boolean>>({});
  const [resolvingKey, setResolvingKey] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const currency = me?.default_currency || "INR";

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, cRes, iRes, qRes] = await Promise.all([
        api<{ items: AccountItem[] }>("/api/v1/accounts"),
        api<{ items: CategoryItem[] }>("/api/v1/categories"),
        api<{ items: StatementImportItem[] }>("/api/v1/imports"),
        api<ReviewQueueData>("/api/v1/review-queue"),
      ]);
      setAccounts(aRes.items);
      setCategories(cRes.items);
      setImports(iRes.items);
      setQueue(qRes);
      if (!accountId && aRes.items.length > 0) {
        const bank = aRes.items.find((a) => a.kind === "savings" || a.kind === "credit_card") ?? aRes.items[0];
        setAccountId(String(bank.id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load imports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setLiveStatus("Uploading statement and launching Gemini 4 Vertex AI pipeline...");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("source_role", sourceRole);
      if (sourceRole === "canonical_ledger" && accountId) fd.append("account_id", accountId);
      if (pdfPassword) fd.append("pdf_password", pdfPassword);

      const created = await api<StatementImportItem>("/api/v1/imports/upload", {
        method: "POST",
        formData: fd,
      });
      setFile(null);
      setPdfPassword("");
      setLiveProgress(5);
      setLiveStatus(`Import #${created.id}: queued`);

      if (typeof EventSource !== "undefined" && !window.location.search.includes("fixtures=1")) {
        const es = new EventSource(`/api/v1/imports/${created.id}/events`);
        es.onmessage = (ev) => {
          try {
            const payload = JSON.parse(ev.data) as {
              stage?: string;
              progress_pct?: number;
              detail?: string;
            };
            if (typeof payload.progress_pct === "number") setLiveProgress(payload.progress_pct);
            setLiveStatus(
              `Import #${created.id} [${payload.stage || "processing"}]: ${payload.detail || ""}`,
            );
            if (payload.stage === "completed" || payload.stage === "failed") {
              es.close();
              void load();
            }
          } catch {
            // ignore keepalive parse
          }
        };
        es.onerror = () => {
          es.close();
          void load();
        };
      } else {
        await load();
      }
    } catch (err) {
      setLiveProgress(null);
      setLiveStatus(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const resolveMerchant = async (merchantClean: string, categoryIdStr: string) => {
    if (!categoryIdStr) return;
    const saveRule = saveRuleMap[merchantClean] ?? true;
    setResolvingKey(merchantClean);
    setReviewError(null);
    try {
      await api("/api/v1/review-queue/resolve", {
        method: "POST",
        body: {
          merchant_clean: merchantClean,
          category_id: Number(categoryIdStr),
          save_rule: saveRule,
        },
      });
      setQueue((prev) => ({
        ...prev,
        merchant_groups: prev.merchant_groups.filter((g) => g.merchant_clean !== merchantClean),
      }));
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "Failed to apply category");
    } finally {
      setResolvingKey(null);
    }
  };

  const handleAssetLink = async (txnId: number, assetId: number, approve: boolean) => {
    await api("/api/v1/review-queue/link-asset", {
      method: "POST",
      body: { transaction_id: txnId, asset_account_id: assetId, approve },
    });
    setQueue((prev) => ({
      ...prev,
      suggested_asset_links: prev.suggested_asset_links.filter((s) => s.transaction_id !== txnId),
    }));
  };

  const bankOptions = accounts
    .filter((a) => a.kind === "savings" || a.kind === "credit_card" || a.kind === "cash_wallet")
    .map((a) => ({ value: String(a.id), label: `${a.name}${a.account_mask ? ` (XX${a.account_mask})` : ""}` }));
  const catOptions = categories.map((c) => ({ value: String(c.id), label: c.name }));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ingestion Pipeline · Gemini 4 Vision"
        title="Imports & Needs Review"
        subtitle="Upload PDF, XLSX, XLS, CSV, or TXT statements (monthly or full financial year) and triage unknowns once"
      />

      {/* Modal Terminal Card for statement ingestion */}
      <TerminalCard
        title="pipeline://ingest.statement"
        status={<Badge tone="mint">Vertex AI ADC</Badge>}
      >
        <div className="mb-5">
          <h2 className="display text-lg font-medium text-t1">
            Upload Bank, Credit Card, or Payment App Statement
          </h2>
          <p className="mt-1 text-xs text-t2">
            PII headers are redacted locally before Gemini 4 Vision OCR; overlapping periods deduplicate automatically by UTR and row fingerprint.
          </p>
        </div>

        <form onSubmit={handleUpload} className="grid gap-4 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
          <Field label="Statement Role">
            <Select
              ariaLabel="Statement role"
              value={sourceRole}
              onValueChange={(v) => setSourceRole(v as "canonical_ledger" | "enrichment")}
              options={[
                { value: "canonical_ledger", label: "Bank / Credit Card (Canonical Ledger)" },
                { value: "enrichment", label: "CRED / PhonePe (Enrichment Only)" },
              ]}
            />
          </Field>

          {sourceRole === "canonical_ledger" ? (
            <Field label="Target Account">
              <Select
                ariaLabel="Target account"
                value={accountId}
                onValueChange={setAccountId}
                options={bankOptions}
                placeholder="Select bank account"
              />
            </Field>
          ) : (
            <Field label="Enrichment Behavior">
              <div className="mono flex h-10 items-center rounded-input border border-line bg-abyss px-3.5 text-xs text-t3">
                enriches items · skips failed rows
              </div>
            </Field>
          )}

          <Field label="PDF Password (RAM-only, optional)">
            <TextInput
              type="password"
              value={pdfPassword}
              onChange={(e) => setPdfPassword(e.target.value)}
              placeholder="Leave blank if unprotected"
            />
          </Field>

          <div className="flex items-center gap-2.5">
            <label className="t-ui inline-flex h-10 cursor-pointer items-center gap-2 rounded-input border border-dashed border-circuit bg-abyss px-3.5 text-xs font-medium text-t1 hover:border-signal">
              <FileUp className="size-4 text-signal" />
              <span className="max-w-[140px] truncate">{file ? file.name : "Choose file"}</span>
              <input
                type="file"
                accept=".pdf,.xlsx,.xls,.csv,.txt"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <Button variant="accent" size="md" type="submit" disabled={!file || uploading}>
              <Upload className="size-3.5" />
              <span>{uploading ? "Ingesting..." : "Ingest"}</span>
            </Button>
          </div>
        </form>

        {liveStatus && (
          <div className="mt-5 rounded-input border border-circuit bg-abyss p-3.5 space-y-2">
            <div className="mono flex items-center justify-between gap-3 text-xs">
              <span className="text-lime">&gt; {liveStatus}</span>
              {liveProgress != null && <span className="text-ash">{liveProgress}%</span>}
            </div>
            {liveProgress != null && (
              <div className="h-1.5 w-full overflow-hidden rounded-pill bg-raise">
                <div
                  className="h-full bg-signal transition-[width] duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, liveProgress))}%` }}
                />
              </div>
            )}
          </div>
        )}
      </TerminalCard>

      {error ? (
        <ErrorState message={error} retry={() => void load()} />
      ) : loading ? (
        <Skeleton className="h-64" />
      ) : (
        <Tabs.Root defaultValue="review" className="space-y-5">
          <Tabs.List className="inline-flex flex-wrap gap-1 rounded-pill border border-line bg-card p-1">
            <Tabs.Trigger
              value="review"
              className="t-ui cursor-pointer rounded-pill px-4 py-1.5 text-xs font-medium tracking-[0.03em] text-ash data-[state=active]:bg-signal data-[state=active]:text-on-signal"
            >
              Needs Review ({queue.merchant_groups.length})
            </Tabs.Trigger>
            <Tabs.Trigger
              value="links"
              className="t-ui cursor-pointer rounded-pill px-4 py-1.5 text-xs font-medium tracking-[0.03em] text-ash data-[state=active]:bg-signal data-[state=active]:text-on-signal"
            >
              Portfolio Links ({queue.suggested_asset_links.length})
            </Tabs.Trigger>
            <Tabs.Trigger
              value="history"
              className="t-ui cursor-pointer rounded-pill px-4 py-1.5 text-xs font-medium tracking-[0.03em] text-ash data-[state=active]:bg-signal data-[state=active]:text-on-signal"
            >
              Import History ({imports.length})
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="review">
            <Card
              eyebrow="Human-in-the-Loop Triage"
              title="Merchant-Grouped Review Inbox"
              subtitle="Tag a recurring payee once to automatically update all past and future matches with zero extra LLM calls"
            >
              {reviewError && (
                <div className="mono mb-4 rounded-input border border-crit/40 bg-terminal-warm px-3.5 py-2.5 text-xs text-crit">
                  {reviewError}
                </div>
              )}
              {queue.merchant_groups.length === 0 ? (
                <EmptyState
                  title="Inbox zero"
                  body="All transactions are categorized with high confidence."
                />
              ) : (
                <div className="space-y-3">
                  {queue.merchant_groups.map((grp) => {
                    const selected =
                      pickedCat[grp.merchant_clean] ??
                      (grp.suggested_category_id ? String(grp.suggested_category_id) : "");
                    const saveRule = saveRuleMap[grp.merchant_clean] ?? true;
                    return (
                      <div
                        key={grp.merchant_clean}
                        className="t-ui flex flex-col justify-between gap-4 rounded-card border border-line bg-abyss p-4 hover:border-circuit lg:flex-row lg:items-center"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="text-sm font-medium text-t1">{grp.merchant_clean}</span>
                            <Badge tone="med">{grp.count} txns</Badge>
                            <span className="mono text-xs font-medium text-chalk">
                              {formatMoney(grp.total_amount_minor, currency)}
                            </span>
                          </div>
                          {grp.sample_remarks.length > 0 && (
                            <div className="mono text-[11px] text-t3">
                              remarks: {grp.sample_remarks.join(" | ")}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <div className="w-48">
                            <Select
                              ariaLabel={`Pick category for ${grp.merchant_clean}`}
                              value={selected}
                              onValueChange={(v) =>
                                setPickedCat((prev) => ({ ...prev, [grp.merchant_clean]: v }))
                              }
                              options={catOptions}
                              placeholder="Choose category"
                            />
                          </div>
                          <Checkbox
                            checked={saveRule}
                            onCheckedChange={(v) =>
                              setSaveRuleMap((prev) => ({ ...prev, [grp.merchant_clean]: v }))
                            }
                            label="Save rule"
                          />
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!selected || resolvingKey === grp.merchant_clean}
                            onClick={() => void resolveMerchant(grp.merchant_clean, selected)}
                          >
                            {resolvingKey === grp.merchant_clean ? "Applying..." : `Apply (${grp.count})`}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </Tabs.Content>

          <Tabs.Content value="links">
            <Card
              eyebrow="Cross-Account Reconciliation"
              title="Suggested Portfolio Links"
              subtitle="Confirm bank flows (FDs, RDs, SIPs, Gold, Chits) to link and update asset balances automatically"
            >
              {queue.suggested_asset_links.length === 0 ? (
                <EmptyState
                  title="No pending portfolio links"
                  body="When bank statements include FD, RD, SIP, Gold, or Chit transfers, suggestions appear here."
                />
              ) : (
                <div className="space-y-3">
                  {queue.suggested_asset_links.map((s) => (
                    <div
                      key={s.transaction_id}
                      className="t-ui flex flex-col justify-between gap-3 rounded-card border border-line bg-abyss p-4 hover:border-circuit sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link2 className="size-3.5 text-signal" />
                          <span className="text-sm font-medium text-t1">{s.merchant_clean}</span>
                          <Badge tone="violet">{s.suggested_asset_name}</Badge>
                          <span className="mono text-xs font-medium text-chalk">
                            {formatMoney(s.amount_minor, currency)}
                          </span>
                        </div>
                        <p className="mono truncate text-[11px] text-t3">
                          {s.txn_date} | {s.raw_narration}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void handleAssetLink(s.transaction_id, s.suggested_asset_account_id, false)
                          }
                        >
                          Dismiss
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            void handleAssetLink(s.transaction_id, s.suggested_asset_account_id, true)
                          }
                        >
                          Confirm Link
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </Tabs.Content>

          <Tabs.Content value="history">
            <Card
              eyebrow="Audit Trail"
              title="Statement Import Log"
              subtitle="Deterministic balance checksum verification and Gemini 4 token cost per statement"
            >
              {imports.length === 0 ? (
                <EmptyState title="No imports yet" body="Your uploaded statements will appear here." />
              ) : (
                <div className="space-y-3">
                  {imports.map((imp) => (
                    <div
                      key={imp.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-abyss p-4 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mono font-medium text-t1">{imp.file_name}</span>
                          <Badge tone={imp.source_role === "enrichment" ? "violet" : "iris"}>
                            {imp.source_role === "enrichment" ? "Enrichment" : "Canonical"}
                          </Badge>
                          {imp.balance_verified ? (
                            <Badge tone="mint">
                              <ShieldCheck className="size-3" /> Balance Verified
                            </Badge>
                          ) : (
                            <Badge tone={imp.status === "failed" ? "crit" : "ember"}>{imp.status}</Badge>
                          )}
                        </div>
                        <div className="mono text-[11px] text-t3">
                          {imp.provider || imp.file_format.toUpperCase()}
                          {imp.period_start && imp.period_end ? ` · ${imp.period_start} to ${imp.period_end}` : ""}
                        </div>
                        {imp.error_message && (
                          <div className="mono mt-2 rounded-input border border-crit/40 bg-terminal-warm px-3 py-2 text-[11px] text-crit">
                            {imp.error_message}
                          </div>
                        )}
                        {imp.warnings.length > 0 && (
                          <div className="mono mt-1 text-[11px] text-med">{imp.warnings.join(" | ")}</div>
                        )}
                      </div>
                      <div className="mono flex items-center gap-5 text-right">
                        <div>
                          <div className="font-medium text-chalk">+{imp.rows_inserted} rows</div>
                          <div className="text-[11px] text-t3">{imp.rows_skipped_dedup} deduped</div>
                        </div>
                        <div>
                          <div className="flex items-center justify-end gap-1 font-medium text-signal">
                            <CheckCircle2 className="size-3.5" />${imp.estimated_cost_usd.toFixed(4)}
                          </div>
                          <div className="text-[11px] text-t3">Gemini cost</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </Tabs.Content>
        </Tabs.Root>
      )}
    </div>
  );
}
