import { Landmark, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useSession } from "../app/session";
import KpiCard from "../components/KpiCard";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  Select,
  Sheet,
  Skeleton,
  TextInput,
  type Tone,
} from "../components/kit";
import { api } from "../lib/api";
import { formatMoney } from "../lib/format";
import type { AccountItem, AccountKind, AccountsSummary } from "../lib/types";

const ACCOUNT_KIND_OPTIONS: { value: AccountKind; label: string }[] = [
  { value: "savings", label: "Savings / Checking Bank" },
  { value: "credit_card", label: "Credit Card" },
  { value: "cash_wallet", label: "Cash Wallet (ATM)" },
  { value: "fd", label: "Fixed Deposit (FD)" },
  { value: "rd", label: "Recurring Deposit (RD)" },
  { value: "mutual_fund", label: "Mutual Funds" },
  { value: "stock", label: "Stocks / Equities" },
  { value: "epf", label: "EPF / Retirement" },
  { value: "gold", label: "Gold (Physical / Digital / Scheme)" },
  { value: "chit", label: "Chit Fund" },
  { value: "loan", label: "Loan / EMI" },
  { value: "other_asset", label: "Other Offline Asset" },
];

const GROUPS: { eyebrow: string; title: string; kinds: AccountKind[]; tone: Tone }[] = [
  { eyebrow: "Liquid", title: "Liquid Banks & Cash", kinds: ["savings", "cash_wallet"], tone: "mint" },
  { eyebrow: "Fixed Income", title: "Fixed Deposits & RDs", kinds: ["fd", "rd"], tone: "iris" },
  { eyebrow: "Market & Retirement", title: "Stocks, Mutual Funds & EPF", kinds: ["mutual_fund", "stock", "epf"], tone: "violet" },
  { eyebrow: "Offline Vault", title: "Offline Wealth (Gold, Chits & Other)", kinds: ["gold", "chit", "other_asset"], tone: "med" },
  { eyebrow: "Liabilities", title: "Credit Cards & Loans (Liabilities)", kinds: ["credit_card", "loan"], tone: "crit" },
];

export default function AccountsPage() {
  const { me } = useSession();
  const [items, setItems] = useState<AccountItem[]>([]);
  const [summary, setSummary] = useState<AccountsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<AccountItem | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [kind, setKind] = useState<AccountKind>("savings");
  const [institution, setInstitution] = useState("");
  const [mask, setMask] = useState("");
  const [balanceMajor, setBalanceMajor] = useState("");
  const [ratePct, setRatePct] = useState("");
  const [maturityDate, setMaturityDate] = useState("");
  const [goldGrams, setGoldGrams] = useState("");
  const [goldRate, setGoldRate] = useState("");
  const [chitPot, setChitPot] = useState("");
  const [chitPaid, setChitPaid] = useState("");
  const [chitTenure, setChitTenure] = useState("");
  const [saving, setSaving] = useState(false);

  const currency = me?.default_currency || "INR";

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ items: AccountItem[]; summary: AccountsSummary }>("/api/v1/accounts");
      setItems(res.items);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openNew = () => {
    setEditing(null);
    setName("");
    setKind("savings");
    setInstitution("");
    setMask("");
    setBalanceMajor("");
    setRatePct("");
    setMaturityDate("");
    setGoldGrams("");
    setGoldRate("");
    setChitPot("");
    setChitPaid("");
    setChitTenure("");
    setSheetOpen(true);
  };

  const openEdit = (acct: AccountItem) => {
    setEditing(acct);
    setName(acct.name);
    setKind(acct.kind);
    setInstitution(acct.institution);
    setMask(acct.account_mask);
    setBalanceMajor((acct.current_balance_minor / 100).toFixed(2));
    const m = acct.metadata || {};
    setRatePct(m.interest_rate_bps ? String(Number(m.interest_rate_bps) / 100) : "");
    setMaturityDate(String(m.maturity_date || ""));
    setGoldGrams(m.weight_grams != null ? String(m.weight_grams) : "");
    setGoldRate(
      m.manual_rate_per_gram_minor != null ? String(Number(m.manual_rate_per_gram_minor) / 100) : "",
    );
    setChitPot(m.total_pot_minor != null ? String(Number(m.total_pot_minor) / 100) : "");
    setChitPaid(m.paid_months != null ? String(m.paid_months) : "");
    setChitTenure(m.tenure_months != null ? String(m.tenure_months) : "");
    setSheetOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const metadata: Record<string, unknown> = {};
      if (ratePct) metadata.interest_rate_bps = Math.round(Number(ratePct) * 100);
      if (maturityDate) metadata.maturity_date = maturityDate;
      if (kind === "gold" && goldGrams && goldRate) {
        metadata.weight_grams = Number(goldGrams);
        metadata.manual_rate_per_gram_minor = Math.round(Number(goldRate) * 100);
        metadata.purity_karat = 24;
      }
      if (kind === "chit") {
        if (chitPot) metadata.total_pot_minor = Math.round(Number(chitPot) * 100);
        if (chitPaid) metadata.paid_months = Number(chitPaid);
        if (chitTenure) metadata.tenure_months = Number(chitTenure);
      }

      const explicitBalance = balanceMajor.trim() ? Math.round(Number(balanceMajor) * 100) : null;
      if (editing) {
        await api(`/api/v1/accounts/${editing.id}`, {
          method: "PATCH",
          body: {
            name,
            institution,
            account_mask: mask,
            current_balance_minor: explicitBalance,
            metadata,
          },
        });
      } else {
        await api("/api/v1/accounts", {
          method: "POST",
          body: {
            name,
            kind,
            institution,
            account_mask: mask,
            current_balance_minor: explicitBalance,
            metadata,
          },
        });
      }
      setSheetOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Portfolio Registry · Assets & Liabilities"
        title="Accounts & Wealth"
        subtitle="Unified balance sheet across savings banks, cards, FDs, RDs, stocks, mutual funds, EPF, gold, chits, and loans"
        actions={
          <Button variant="accent" size="md" onClick={openNew}>
            <Plus className="size-4" />
            <span>Add Account / Asset</span>
          </Button>
        }
      />

      {error ? (
        <ErrorState message={error} retry={() => void load()} />
      ) : loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : (
        <>
          {summary && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Total Net Worth"
                valueMinor={summary.net_worth_minor}
                currency={currency}
                highlight
              />
              <KpiCard
                label="Liquid Cash & Banks"
                valueMinor={summary.liquid_minor}
                currency={currency}
                dotColor="var(--color-signal)"
              />
              <KpiCard
                label="FDs, RDs, Market & Offline"
                valueMinor={
                  summary.fixed_income_minor + summary.market_minor + summary.offline_retirement_minor
                }
                currency={currency}
                dotColor="var(--color-moss-70)"
              />
              <KpiCard
                label="Total Liabilities"
                valueMinor={summary.liabilities_minor}
                currency={currency}
                dotColor="var(--color-crit)"
              />
            </div>
          )}

          {items.length === 0 ? (
            <EmptyState
              title="No accounts added yet"
              body="Add your savings banks (HDFC, Kotak, SBI), credit cards, FDs, gold, or chits to start tracking your net worth."
              action={
                <Button variant="primary" onClick={openNew}>
                  Add your first account
                </Button>
              }
            />
          ) : (
            <div className="space-y-6">
              {GROUPS.map((grp) => {
                const members = items.filter((a) => grp.kinds.includes(a.kind));
                if (!members.length) return null;
                const groupSum = members.reduce((acc, a) => acc + a.current_balance_minor, 0);
                return (
                  <Card
                    key={grp.title}
                    eyebrow={grp.eyebrow}
                    title={grp.title}
                    action={
                      <span className="display text-base font-medium text-chalk tabular-nums">
                        {formatMoney(groupSum, currency)}
                      </span>
                    }
                  >
                    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                      {members.map((acct) => {
                        const m = acct.metadata || {};
                        return (
                          <button
                            key={acct.id}
                            type="button"
                            onClick={() => openEdit(acct)}
                            className="t-ui flex cursor-pointer flex-col justify-between rounded-card border border-line bg-abyss p-5 text-left hover:border-signal"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <Landmark className="size-3.5 shrink-0 text-moss-70" />
                                  <span className="truncate text-sm font-medium text-t1">
                                    {acct.name}
                                  </span>
                                </div>
                                <div className="mono mt-1 truncate text-[11px] text-t3">
                                  {acct.institution || acct.kind}
                                  {acct.account_mask ? ` · XX${acct.account_mask}` : ""}
                                </div>
                              </div>
                              <Badge tone={grp.tone}>{acct.kind.replace("_", " ")}</Badge>
                            </div>

                            <div className="mt-5 flex items-end justify-between gap-2">
                              <div className="display text-[22px] font-medium text-chalk tabular-nums">
                                {formatMoney(acct.current_balance_minor, acct.currency)}
                              </div>
                              {acct.pending_links > 0 && (
                                <Badge tone="med">{acct.pending_links} link pending</Badge>
                              )}
                            </div>

                            <div className="mono mt-2.5 flex flex-wrap gap-2.5 text-[11px] text-ash">
                              {Boolean(m.interest_rate_bps) && (
                                <span>{(Number(m.interest_rate_bps) / 100).toFixed(2)}% p.a.</span>
                              )}
                              {Boolean(m.maturity_date) && <span>Matures {String(m.maturity_date)}</span>}
                              {Boolean(m.weight_grams) && <span>{String(m.weight_grams)}g</span>}
                              {Boolean(m.tenure_months) && (
                                <span>
                                  Chit {String(m.paid_months || 0)}/{String(m.tenure_months)} mo
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        eyebrow="Portfolio Editor"
        title={editing ? `Edit ${editing.name}` : "Add Account or Offline Asset"}
        description="Save changes to update your unified net worth balance"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <Field label="Instrument Type">
              <Select
                ariaLabel="Instrument type"
                value={kind}
                onValueChange={(v) => setKind(v as AccountKind)}
                options={ACCOUNT_KIND_OPTIONS}
              />
            </Field>
          )}
          <Field label="Account / Asset Name">
            <TextInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., HDFC Savings, SBI STDR FD, 24K Gold"
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Institution / Custodian">
              <TextInput
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="HDFC / Kotak / Offline"
              />
            </Field>
            <Field label="Last 4 Digits (Optional)">
              <TextInput
                value={mask}
                onChange={(e) => setMask(e.target.value)}
                placeholder="4236"
                maxLength={8}
              />
            </Field>
          </div>
          <Field
            label={
              kind === "gold"
                ? "Manual Override (Blank auto-calcs grams x rate)"
                : "Current Balance / Value (INR)"
            }
          >
            <TextInput
              type="number"
              step="0.01"
              value={balanceMajor}
              onChange={(e) => setBalanceMajor(e.target.value)}
              placeholder="50000.00"
              required={kind !== "gold"}
            />
          </Field>

          {(kind === "fd" || kind === "rd" || kind === "loan" || kind === "epf") && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Interest Rate (% p.a.)">
                <TextInput
                  type="number"
                  step="0.05"
                  value={ratePct}
                  onChange={(e) => setRatePct(e.target.value)}
                  placeholder="7.10"
                />
              </Field>
              <Field label="Maturity Date (YYYY-MM-DD)">
                <TextInput
                  value={maturityDate}
                  onChange={(e) => setMaturityDate(e.target.value)}
                  placeholder="2026-08-01"
                />
              </Field>
            </div>
          )}

          {kind === "gold" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Weight (grams)">
                <TextInput
                  type="number"
                  step="0.01"
                  value={goldGrams}
                  onChange={(e) => setGoldGrams(e.target.value)}
                  placeholder="20.0"
                />
              </Field>
              <Field label="Rate per gram (INR)">
                <TextInput
                  type="number"
                  step="0.01"
                  value={goldRate}
                  onChange={(e) => setGoldRate(e.target.value)}
                  placeholder="7500"
                />
              </Field>
            </div>
          )}

          {kind === "chit" && (
            <div className="grid grid-cols-3 gap-2">
              <Field label="Total Pot">
                <TextInput value={chitPot} onChange={(e) => setChitPot(e.target.value)} placeholder="120000" />
              </Field>
              <Field label="Paid Mos">
                <TextInput value={chitPaid} onChange={(e) => setChitPaid(e.target.value)} placeholder="10" />
              </Field>
              <Field label="Tenure">
                <TextInput value={chitTenure} onChange={(e) => setChitTenure(e.target.value)} placeholder="20" />
              </Field>
            </div>
          )}

          <div className="flex justify-end gap-2.5 border-t border-divider pt-4">
            <Button type="button" variant="ghost" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Account"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
