import {
  Bitcoin,
  Car,
  CreditCard,
  Gem,
  Home,
  Landmark,
  Plus,
  Shield,
  TrendingUp,
} from "lucide-react";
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
import { formatCompactMoney, formatMoney, SUPPORTED_CURRENCIES } from "../lib/format";
import type { AccountItem, AccountKind, AccountsSummary } from "../lib/types";

const ACCOUNT_KIND_OPTIONS: { value: AccountKind; label: string }[] = [
  { value: "savings", label: "Asset · Savings / Checking Bank" },
  { value: "cash_wallet", label: "Asset · Cash Wallet (ATM)" },
  { value: "fd", label: "Asset · Fixed Deposit (FD)" },
  { value: "rd", label: "Asset · Recurring Deposit (RD)" },
  { value: "mutual_fund", label: "Asset · Mutual Funds" },
  { value: "stock", label: "Asset · Stocks / Equities" },
  { value: "crypto", label: "Asset · Crypto Wallet / Exchange" },
  { value: "property", label: "Asset · Real Estate / Property" },
  { value: "vehicle", label: "Asset · Vehicle (Car / Bike)" },
  { value: "epf", label: "Asset · EPF / PPF / Retirement" },
  { value: "gold", label: "Asset · Gold (Physical / Digital / Scheme)" },
  { value: "chit", label: "Asset · Chit Fund" },
  { value: "other_asset", label: "Asset · Other Asset / Collectibles" },
  { value: "credit_card", label: "Debt · Credit Card" },
  { value: "mortgage", label: "Debt · Home Loan / Mortgage" },
  { value: "auto_loan", label: "Debt · Auto / Vehicle Loan" },
  { value: "loan", label: "Debt · Personal / Education Loan" },
  { value: "other_liability", label: "Debt · Other Liability" },
];

const ASSET_GROUPS: { eyebrow: string; title: string; kinds: AccountKind[]; tone: Tone }[] = [
  { eyebrow: "Liquid", title: "Banks & Cash", kinds: ["savings", "cash_wallet"], tone: "mint" },
  { eyebrow: "Fixed Income", title: "Fixed Deposits & RDs", kinds: ["fd", "rd"], tone: "iris" },
  {
    eyebrow: "Investments & Crypto",
    title: "Stocks, Mutual Funds & Crypto",
    kinds: ["mutual_fund", "stock", "crypto"],
    tone: "violet",
  },
  {
    eyebrow: "Real Assets",
    title: "Properties & Vehicles",
    kinds: ["property", "vehicle"],
    tone: "info",
  },
  {
    eyebrow: "Retirement & Vault",
    title: "EPF, Gold, Chits & Other Assets",
    kinds: ["epf", "gold", "chit", "other_asset"],
    tone: "med",
  },
];

const DEBT_GROUPS: { eyebrow: string; title: string; kinds: AccountKind[]; tone: Tone }[] = [
  {
    eyebrow: "Revolving & Loans",
    title: "Credit Cards, Mortgages & Loans",
    kinds: ["credit_card", "mortgage", "auto_loan", "loan", "other_liability"],
    tone: "crit",
  },
];

function KindIcon({ kind }: { kind: AccountKind }) {
  if (kind === "crypto") return <Bitcoin className="size-3.5 shrink-0 text-lime" />;
  if (kind === "property" || kind === "mortgage") return <Home className="size-3.5 shrink-0 text-moss-70" />;
  if (kind === "vehicle" || kind === "auto_loan") return <Car className="size-3.5 shrink-0 text-moss-70" />;
  if (kind === "stock" || kind === "mutual_fund") return <TrendingUp className="size-3.5 shrink-0 text-signal" />;
  if (kind === "credit_card") return <CreditCard className="size-3.5 shrink-0 text-crit" />;
  if (kind === "epf") return <Shield className="size-3.5 shrink-0 text-moss-70" />;
  if (kind === "gold" || kind === "chit") return <Gem className="size-3.5 shrink-0 text-lime" />;
  return <Landmark className="size-3.5 shrink-0 text-moss-70" />;
}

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
  const [acctCurrency, setAcctCurrency] = useState("INR");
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
  // Crypto / Property / Vehicle fields
  const [cryptoSymbol, setCryptoSymbol] = useState("");
  const [cryptoQty, setCryptoQty] = useState("");
  const [cryptoPrice, setCryptoPrice] = useState("");
  const [assetSubtitle, setAssetSubtitle] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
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

  const openNew = (defaultKind: AccountKind = "savings") => {
    setEditing(null);
    setName("");
    setKind(defaultKind);
    setAcctCurrency(currency);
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
    setCryptoSymbol("");
    setCryptoQty("");
    setCryptoPrice("");
    setAssetSubtitle("");
    setPurchasePrice("");
    setSheetOpen(true);
  };

  const openEdit = (acct: AccountItem) => {
    setEditing(acct);
    setName(acct.name);
    setKind(acct.kind);
    setAcctCurrency(acct.currency || currency);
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
    setCryptoSymbol(String(m.symbol || ""));
    setCryptoQty(m.quantity != null ? String(m.quantity) : "");
    setCryptoPrice(m.unit_price_minor != null ? String(Number(m.unit_price_minor) / 100) : "");
    setAssetSubtitle(String(m.location || m.make_model || ""));
    setPurchasePrice(m.purchase_price_minor != null ? String(Number(m.purchase_price_minor) / 100) : "");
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
      if (kind === "crypto") {
        if (cryptoSymbol) metadata.symbol = cryptoSymbol.trim().toUpperCase();
        if (cryptoQty) metadata.quantity = Number(cryptoQty);
        if (cryptoPrice) metadata.unit_price_minor = Math.round(Number(cryptoPrice) * 100);
      }
      if (kind === "property") {
        if (assetSubtitle) metadata.location = assetSubtitle.trim();
        if (purchasePrice) metadata.purchase_price_minor = Math.round(Number(purchasePrice) * 100);
      }
      if (kind === "vehicle") {
        if (assetSubtitle) metadata.make_model = assetSubtitle.trim();
        if (purchasePrice) metadata.purchase_price_minor = Math.round(Number(purchasePrice) * 100);
      }

      const explicitBalance = balanceMajor.trim() ? Math.round(Number(balanceMajor) * 100) : null;
      if (editing) {
        await api(`/api/v1/accounts/${editing.id}`, {
          method: "PATCH",
          body: {
            name,
            institution,
            account_mask: mask,
            currency: acctCurrency,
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
            currency: acctCurrency,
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

  const renderGroupCard = (grp: { eyebrow: string; title: string; kinds: AccountKind[]; tone: Tone }) => {
    const members = items.filter((a) => grp.kinds.includes(a.kind));
    if (!members.length) return null;
    const groupSum = members.reduce((acc, a) => acc + (a.converted_balance_minor ?? a.current_balance_minor), 0);
    return (
      <Card
        key={grp.title}
        eyebrow={grp.eyebrow}
        title={grp.title}
        action={
          <span
            className={`display text-base font-medium tabular-nums ${
              grp.tone === "crit" ? "text-crit" : "text-chalk"
            }`}
          >
            {grp.tone === "crit" ? "-" : ""}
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
                      <KindIcon kind={acct.kind} />
                      <span className="truncate text-sm font-medium text-t1">{acct.name}</span>
                    </div>
                    <div className="mono mt-1 truncate text-[11px] text-t3">
                      {acct.institution || acct.kind.replace("_", " ")}
                      {acct.account_mask ? ` · XX${acct.account_mask}` : ""}
                    </div>
                  </div>
                  <Badge tone={grp.tone}>{acct.kind.replace("_", " ")}</Badge>
                </div>

                <div className="mt-5 flex items-end justify-between gap-2">
                  <div>
                    <div
                      className={`display text-[22px] font-medium tabular-nums ${
                        acct.is_liability ? "text-crit" : "text-chalk"
                      }`}
                    >
                      {formatMoney(acct.current_balance_minor, acct.currency)}
                    </div>
                    {acct.currency !== currency && acct.converted_balance_minor != null && (
                      <div className="mono mt-0.5 text-[11px] text-t3">
                        ≈ {formatMoney(acct.converted_balance_minor, currency)}
                      </div>
                    )}
                  </div>
                  {acct.pending_links > 0 && <Badge tone="med">{acct.pending_links} link pending</Badge>}
                </div>

                <div className="mono mt-2.5 flex flex-wrap gap-2.5 text-[11px] text-ash">
                  {Boolean(m.symbol && m.quantity) && (
                    <span>
                      {String(m.quantity)} {String(m.symbol)}
                    </span>
                  )}
                  {Boolean(m.location) && <span>{String(m.location)}</span>}
                  {Boolean(m.make_model) && <span>{String(m.make_model)}</span>}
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
  };

  const totalAssets = summary?.total_assets_minor ?? 0;
  const totalDebts = summary?.total_liabilities_minor ?? 0;
  const grossPosition = Math.max(1, totalAssets + totalDebts);
  const assetsPct = Math.round((totalAssets / grossPosition) * 100);
  const debtsPct = 100 - assetsPct;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Balance Sheet · Assets & Debts"
        title="Accounts & Wealth"
        subtitle="Track banks, crypto, properties, vehicles, stocks, mutual funds, FDs, gold, chits, cards, mortgages, and loans"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => openNew("mortgage")}>
              <Plus className="size-3.5" />
              <span>Add Debt</span>
            </Button>
            <Button variant="accent" size="md" onClick={() => openNew("savings")}>
              <Plus className="size-4" />
              <span>Add Asset / Account</span>
            </Button>
          </div>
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
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard
                  label="Total Net Worth"
                  valueMinor={summary.net_worth_minor}
                  currency={currency}
                  highlight
                />
                <KpiCard
                  label="Total Assets"
                  valueMinor={summary.total_assets_minor}
                  currency={currency}
                  dotColor="var(--color-signal)"
                  note={`Liquid ${formatCompactMoney(summary.liquid_minor, currency)}`}
                />
                <KpiCard
                  label="Crypto, Property & Vehicles"
                  valueMinor={(summary.crypto_minor ?? 0) + (summary.property_vehicle_minor ?? 0)}
                  currency={currency}
                  dotColor="var(--color-lime)"
                  note={`Market ${formatCompactMoney(summary.market_minor, currency)}`}
                />
                <KpiCard
                  label="Total Debts"
                  valueMinor={summary.liabilities_minor}
                  currency={currency}
                  dotColor="var(--color-crit)"
                  note={`Debt/Asset ratio ${summary.debt_to_asset_pct ?? 0}%`}
                />
              </div>

              {/* Assets vs Debts visual balance bar */}
              <div className="rounded-card border border-line bg-card p-4">
                <div className="mono mb-2 flex items-center justify-between text-[11px]">
                  <span className="text-signal">
                    ASSETS · {formatMoney(totalAssets, currency)} ({assetsPct}%)
                  </span>
                  <span className="text-crit">
                    DEBTS · {formatMoney(totalDebts, currency)} ({debtsPct}%)
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-pill bg-ground">
                  <div className="h-full bg-signal transition-[width]" style={{ width: `${assetsPct}%` }} />
                  <div className="h-full bg-crit transition-[width]" style={{ width: `${debtsPct}%` }} />
                </div>
              </div>
            </>
          )}

          {items.length === 0 ? (
            <EmptyState
              title="No accounts or assets added yet"
              body="Add your banks, crypto wallets, properties, vehicles, investments, credit cards, or mortgages to build your balance sheet."
              action={
                <Button variant="primary" onClick={() => openNew("savings")}>
                  Add your first asset
                </Button>
              }
            />
          ) : (
            <div className="space-y-8">
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-divider pb-2">
                  <h2 className="display text-sm font-medium uppercase tracking-[0.06em] text-signal">
                    Assets
                  </h2>
                  <span className="mono text-xs text-t2">{formatMoney(totalAssets, currency)}</span>
                </div>
                <div className="space-y-5">{ASSET_GROUPS.map(renderGroupCard)}</div>
              </section>

              {items.some((a) => a.is_liability) && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between border-b border-divider pb-2">
                    <h2 className="display text-sm font-medium uppercase tracking-[0.06em] text-crit">
                      Debts &amp; Liabilities
                    </h2>
                    <span className="mono text-xs text-crit">-{formatMoney(totalDebts, currency)}</span>
                  </div>
                  <div className="space-y-5">{DEBT_GROUPS.map(renderGroupCard)}</div>
                </section>
              )}
            </div>
          )}
        </>
      )}

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        eyebrow="Balance Sheet Editor"
        title={editing ? `Edit ${editing.name}` : "Add Asset or Debt"}
        description="Save changes to update your unified net worth balance sheet"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <Field label="Asset / Debt Class">
              <Select
                ariaLabel="Instrument type"
                value={kind}
                onValueChange={(v) => setKind(v as AccountKind)}
                options={ACCOUNT_KIND_OPTIONS}
              />
            </Field>
          )}
          <Field label="Name">
            <TextInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., HDFC Savings, Ledger BTC Vault, 2BHK Apartment, Honda City, Home Loan"
              required
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Institution / Custodian">
              <TextInput
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="HDFC / Ledger / IBKR"
              />
            </Field>
            <Field label="Currency">
              <Select
                ariaLabel="Account currency"
                value={acctCurrency}
                onValueChange={setAcctCurrency}
                options={SUPPORTED_CURRENCIES.map((c) => ({ value: c, label: c }))}
              />
            </Field>
            <Field label="Last 4 Digits">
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
                : kind === "crypto"
                  ? "Manual Override (Blank auto-calcs qty x unit price)"
                  : `Current Value / Balance (${acctCurrency})`
            }
          >
            <TextInput
              type="number"
              step="0.01"
              value={balanceMajor}
              onChange={(e) => setBalanceMajor(e.target.value)}
              placeholder="50000.00"
              required={kind !== "gold" && kind !== "crypto"}
            />
          </Field>

          {kind === "crypto" && (
            <div className="grid grid-cols-3 gap-2">
              <Field label="Symbol">
                <TextInput
                  value={cryptoSymbol}
                  onChange={(e) => setCryptoSymbol(e.target.value)}
                  placeholder="BTC"
                />
              </Field>
              <Field label="Quantity">
                <TextInput
                  type="number"
                  step="0.0001"
                  value={cryptoQty}
                  onChange={(e) => setCryptoQty(e.target.value)}
                  placeholder="0.25"
                />
              </Field>
              <Field label={`Price (${currency})`}>
                <TextInput
                  type="number"
                  step="0.01"
                  value={cryptoPrice}
                  onChange={(e) => setCryptoPrice(e.target.value)}
                  placeholder="7500000"
                />
              </Field>
            </div>
          )}

          {(kind === "property" || kind === "vehicle") && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={kind === "property" ? "Location / City" : "Make, Model & Year"}>
                <TextInput
                  value={assetSubtitle}
                  onChange={(e) => setAssetSubtitle(e.target.value)}
                  placeholder={kind === "property" ? "Bengaluru, KA" : "Hyundai Creta 2024"}
                />
              </Field>
              <Field label={`Purchase Price (${currency})`}>
                <TextInput
                  type="number"
                  step="0.01"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="1800000"
                />
              </Field>
            </div>
          )}

          {(kind === "fd" ||
            kind === "rd" ||
            kind === "loan" ||
            kind === "mortgage" ||
            kind === "auto_loan" ||
            kind === "epf") && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Interest Rate (% p.a.)">
                <TextInput
                  type="number"
                  step="0.05"
                  value={ratePct}
                  onChange={(e) => setRatePct(e.target.value)}
                  placeholder="8.50"
                />
              </Field>
              <Field label="Maturity / Payoff Date">
                <TextInput
                  value={maturityDate}
                  onChange={(e) => setMaturityDate(e.target.value)}
                  placeholder="2032-08-01"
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
              <Field label={`Rate per gram (${currency})`}>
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
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Entry"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
