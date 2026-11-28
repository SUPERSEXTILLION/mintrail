import { ArrowDown, ArrowUp, ArrowUpDown, Download, Plus, RotateCcw, Split, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useSession } from "../app/session";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DateRangePopover,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  TextInput,
} from "../components/kit";
import { api } from "../lib/api";
import { formatMoney } from "../lib/format";
import type { AccountItem, CategoryItem, TransactionItem } from "../lib/types";

type SortKey = "date_desc" | "date_asc" | "amount_desc" | "amount_asc" | "merchant_asc";
type DirectionFilter = "all" | "debit" | "credit";

type TxnsResponse = {
  total: number;
  limit: number;
  offset: number;
  summary?: {
    credit_minor: number;
    debit_minor: number;
    net_minor: number;
  };
  items: TransactionItem[];
};

const PAGE_SIZE = 50;

export default function TransactionsPage() {
  const { me } = useSession();
  const [txns, setTxns] = useState<TransactionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<{ credit_minor: number; debit_minor: number; net_minor: number }>({
    credit_minor: 0,
    debit_minor: 0,
    net_minor: 0,
  });
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & sorting (most recent spend on top by default)
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [direction, setDirection] = useState<DirectionFilter>("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [onlyReview, setOnlyReview] = useState(false);
  const [dateRange, setDateRange] = useState<{ from: string; to: string } | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>("date_desc");
  const [offset, setOffset] = useState(0);

  // Category creation sheet
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatKind, setNewCatKind] = useState<"expense" | "income" | "transfer" | "investment">("expense");

  // Quick-Add Transaction sheet
  const [addOpen, setAddOpen] = useState(false);
  const [addAccountId, setAddAccountId] = useState("");
  const [addDate, setAddDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [addDirection, setAddDirection] = useState<"debit" | "credit">("debit");
  const [addAmount, setAddAmount] = useState("");
  const [addMerchant, setAddMerchant] = useState("");
  const [addType, setAddType] = useState<TransactionItem["txn_type"]>("expense");
  const [addCategoryId, setAddCategoryId] = useState("");
  const [addNotes, setAddNotes] = useState("");
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Split Transaction sheet
  const [splitTxn, setSplitTxn] = useState<TransactionItem | null>(null);
  const [splitParts, setSplitParts] = useState<
    { amount: string; category_id: string; merchant_clean: string; notes: string }[]
  >([]);
  const [splitSaving, setSplitSaving] = useState(false);
  const [splitError, setSplitError] = useState<string | null>(null);

  const currency = me?.default_currency || "INR";

  const hasActiveFilters = Boolean(
    appliedSearch ||
      direction !== "all" ||
      typeFilter !== "all" ||
      accountFilter !== "all" ||
      categoryFilter !== "all" ||
      onlyReview ||
      dateRange !== null,
  );

  const loadMeta = async () => {
    try {
      const [aRes, cRes] = await Promise.all([
        api<{ items: AccountItem[] }>("/api/v1/accounts"),
        api<{ items: CategoryItem[] }>("/api/v1/categories"),
      ]);
      setAccounts(aRes.items);
      setCategories(cRes.items);
    } catch {
      // meta errors surface on main load
    }
  };

  const loadTransactions = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (appliedSearch.trim()) params.set("q", appliedSearch.trim());
      if (direction !== "all") params.set("direction", direction);
      if (typeFilter !== "all") params.set("txn_type", typeFilter);
      if (accountFilter !== "all") params.set("account_id", accountFilter);
      if (categoryFilter === "uncategorized") {
        params.set("uncategorized", "true");
      } else if (categoryFilter !== "all") {
        params.set("category_id", categoryFilter);
      }
      if (onlyReview) params.set("needs_review", "true");
      if (dateRange) {
        params.set("from", dateRange.from);
        params.set("to", dateRange.to);
      }
      params.set("sort_by", sortBy);
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String(offset));

      const tRes = await api<TxnsResponse>(`/api/v1/transactions?${params.toString()}`);
      setTxns(tRes.items);
      setTotal(tRes.total ?? tRes.items.length);
      if (tRes.summary) {
        setSummary(tRes.summary);
      } else {
        const cr = tRes.items
          .filter((i) => i.direction === "credit")
          .reduce((acc, i) => acc + i.amount_minor, 0);
        const dr = tRes.items
          .filter((i) => i.direction === "debit")
          .reduce((acc, i) => acc + i.amount_minor, 0);
        setSummary({ credit_minor: cr, debit_minor: dr, net_minor: cr - dr });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMeta();
  }, []);

  useEffect(() => {
    void loadTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedSearch, direction, typeFilter, accountFilter, categoryFilter, onlyReview, dateRange, sortBy, offset]);

  const resetFilters = () => {
    setSearch("");
    setAppliedSearch("");
    setDirection("all");
    setTypeFilter("all");
    setAccountFilter("all");
    setCategoryFilter("all");
    setOnlyReview(false);
    setDateRange(null);
    setSortBy("date_desc");
    setOffset(0);
  };

  const toggleHeaderSort = (field: "date" | "amount") => {
    setOffset(0);
    if (field === "date") {
      setSortBy((prev) => (prev === "date_desc" ? "date_asc" : "date_desc"));
    } else {
      setSortBy((prev) => (prev === "amount_desc" ? "amount_asc" : "amount_desc"));
    }
  };

  const changeCategory = async (txnId: number, categoryIdStr: string) => {
    const cid = Number(categoryIdStr);
    const updated = await api<TransactionItem>(`/api/v1/transactions/${txnId}`, {
      method: "PATCH",
      body: { category_id: cid },
    });
    const cat = categories.find((c) => c.id === cid);
    setTxns((prev) =>
      prev.map((t) =>
        t.id === txnId
          ? {
              ...t,
              category_id: cid,
              category_name: cat?.name || updated.category_name || t.category_name,
              txn_type: updated.txn_type || t.txn_type,
              needs_review: false,
            }
          : t,
      ),
    );
  };

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await api("/api/v1/categories", {
      method: "POST",
      body: { name: newCatName.trim(), kind: newCatKind, color_token: "mint" },
    });
    setNewCatName("");
    setCatModalOpen(false);
    await loadMeta();
  };

  const openQuickAdd = () => {
    setAddError(null);
    setAddAccountId(accounts[0] ? String(accounts[0].id) : "");
    setAddDate(new Date().toISOString().slice(0, 10));
    setAddDirection("debit");
    setAddAmount("");
    setAddMerchant("");
    setAddType("expense");
    setAddCategoryId("");
    setAddNotes("");
    setAddOpen(true);
  };

  const submitQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    const amtMinor = Math.round(Number(addAmount) * 100);
    if (!addAccountId || !Number.isFinite(amtMinor) || amtMinor <= 0 || !addMerchant.trim()) {
      setAddError("Select an account, enter a positive amount, and provide a merchant name.");
      return;
    }
    setAddSaving(true);
    try {
      await api("/api/v1/transactions", {
        method: "POST",
        body: {
          account_id: Number(addAccountId),
          txn_date: addDate.trim(),
          direction: addDirection,
          amount_minor: amtMinor,
          txn_type: addType,
          merchant_clean: addMerchant.trim(),
          category_id: addCategoryId ? Number(addCategoryId) : null,
          notes: addNotes.trim(),
        },
      });
      setAddOpen(false);
      setOffset(0);
      await loadTransactions();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Failed to add transaction");
    } finally {
      setAddSaving(false);
    }
  };

  const openSplit = (txn: TransactionItem) => {
    const half = Math.floor(txn.amount_minor / 2);
    const rest = txn.amount_minor - half;
    setSplitTxn(txn);
    setSplitError(null);
    setSplitParts([
      {
        amount: (half / 100).toFixed(2),
        category_id: txn.category_id ? String(txn.category_id) : "",
        merchant_clean: txn.merchant_clean,
        notes: "",
      },
      {
        amount: (rest / 100).toFixed(2),
        category_id: "",
        merchant_clean: txn.merchant_clean,
        notes: "",
      },
    ]);
  };

  const splitSumMinor = splitParts.reduce((acc, p) => {
    const v = Math.round(Number(p.amount) * 100);
    return acc + (Number.isFinite(v) && v > 0 ? v : 0);
  }, 0);
  const splitRemainingMinor = (splitTxn?.amount_minor ?? 0) - splitSumMinor;

  const submitSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitTxn) return;
    setSplitError(null);
    if (splitRemainingMinor !== 0) {
      setSplitError("Split amounts must add up to the exact original transaction amount.");
      return;
    }
    const payloadSplits = splitParts.map((p) => ({
      amount_minor: Math.round(Number(p.amount) * 100),
      category_id: p.category_id ? Number(p.category_id) : null,
      merchant_clean: p.merchant_clean.trim() || splitTxn.merchant_clean,
      notes: p.notes.trim(),
    }));
    if (payloadSplits.some((p) => !Number.isFinite(p.amount_minor) || p.amount_minor <= 0)) {
      setSplitError("Every split line must have an amount greater than 0.");
      return;
    }
    setSplitSaving(true);
    try {
      await api(`/api/v1/transactions/${splitTxn.id}/split`, {
        method: "POST",
        body: { splits: payloadSplits },
      });
      setSplitTxn(null);
      await loadTransactions();
    } catch (err) {
      setSplitError(err instanceof Error ? err.message : "Failed to split transaction");
    } finally {
      setSplitSaving(false);
    }
  };

  const deleteTransaction = async (txnId: number) => {
    await api(`/api/v1/transactions/${txnId}`, { method: "DELETE" });
    await loadTransactions();
  };

  const catOptions = categories.map((c) => ({ value: String(c.id), label: c.name }));
  const accountFilterOptions = [
    { value: "all", label: "All accounts" },
    ...accounts.map((a) => ({ value: String(a.id), label: a.name })),
  ];
  const categoryFilterOptions = [
    { value: "all", label: "All categories" },
    { value: "uncategorized", label: "Uncategorized" },
    ...catOptions,
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Canonical Ledger · Enriched"
        title="Transactions"
        subtitle="Filter by direction, account, category, type, or date range with recent activity on top"
        actions={
          <>
            <Button variant="accent" size="sm" onClick={openQuickAdd}>
              <Plus className="size-3.5" />
              <span>Add Transaction</span>
            </Button>
            <Button variant="engraved" size="sm" onClick={() => setCatModalOpen(true)}>
              <Plus className="size-3.5" />
              <span>New Category</span>
            </Button>
            <a
              href="/api/v1/transactions/export.csv"
              className="t-ui inline-flex h-8 items-center gap-1.5 rounded-button border border-line bg-card px-3 text-xs font-medium text-t2 hover:border-circuit hover:text-t1"
            >
              <Download className="size-3.5" />
              <span>Export CSV</span>
            </a>
          </>
        }
      />

      <Card>
        {/* Filter & Sort Command Bar */}
        <div className="mb-5 space-y-3 border-b border-divider pb-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <form
              className="flex min-w-[220px] flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setOffset(0);
                setAppliedSearch(search);
              }}
            >
              <TextInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search merchant, UPI remark, narration, UTR..."
                aria-label="Search transactions"
              />
              <Button type="submit" variant="engraved" size="md">
                Search
              </Button>
            </form>

            <SegmentedControl
              label="Direction filter"
              value={direction}
              onChange={(v) => {
                setOffset(0);
                setDirection(v);
              }}
              options={[
                ["all", "All"],
                ["debit", "Debits"],
                ["credit", "Credits"],
              ]}
            />

            <DateRangePopover
              active={dateRange !== null}
              from={dateRange?.from || ""}
              to={dateRange?.to || ""}
              onSelect={(r) => {
                setOffset(0);
                setDateRange(r);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-44">
              <Select
                ariaLabel="Filter by account"
                value={accountFilter}
                onValueChange={(v) => {
                  setOffset(0);
                  setAccountFilter(v);
                }}
                options={accountFilterOptions}
              />
            </div>

            <div className="w-48">
              <Select
                ariaLabel="Filter by category"
                value={categoryFilter}
                onValueChange={(v) => {
                  setOffset(0);
                  setCategoryFilter(v);
                }}
                options={categoryFilterOptions}
              />
            </div>

            <div className="w-40">
              <Select
                ariaLabel="Filter by transaction type"
                value={typeFilter}
                onValueChange={(v) => {
                  setOffset(0);
                  setTypeFilter(v);
                }}
                options={[
                  { value: "all", label: "All types" },
                  { value: "expense", label: "Expenses" },
                  { value: "income", label: "Income" },
                  { value: "transfer", label: "Self-Transfers" },
                  { value: "investment_flow", label: "Investments" },
                  { value: "cash_withdrawal", label: "ATM Cash" },
                  { value: "refund", label: "Refunds" },
                ]}
              />
            </div>

            <div className="w-44">
              <Select
                ariaLabel="Sort transactions"
                value={sortBy}
                onValueChange={(v) => {
                  setOffset(0);
                  setSortBy(v as SortKey);
                }}
                options={[
                  { value: "date_desc", label: "Sort: Newest first" },
                  { value: "date_asc", label: "Sort: Oldest first" },
                  { value: "amount_desc", label: "Sort: Highest amount" },
                  { value: "amount_asc", label: "Sort: Lowest amount" },
                  { value: "merchant_asc", label: "Sort: Merchant A-Z" },
                ]}
              />
            </div>

            <div className="px-1">
              <Checkbox
                checked={onlyReview}
                onCheckedChange={(v) => {
                  setOffset(0);
                  setOnlyReview(v);
                }}
                label="Needs review"
              />
            </div>

            {hasActiveFilters && (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="size-3.5" />
                <span>Clear</span>
              </Button>
            )}
          </div>
        </div>

        {/* Filtered totals summary strip */}
        {!loading && !error && (
          <div className="mono mb-4 flex flex-wrap items-center justify-between gap-3 rounded-input border border-line bg-abyss px-4 py-2.5 text-xs">
            <span className="text-ash">
              Showing <span className="text-t1">{txns.length}</span> of{" "}
              <span className="text-t1">{total}</span> transactions
            </span>
            <div className="flex flex-wrap items-center gap-5">
              <span>
                <span className="text-t3">Credits: </span>
                <span className="font-medium text-signal">
                  +{formatMoney(summary.credit_minor, currency)}
                </span>
              </span>
              <span>
                <span className="text-t3">Debits: </span>
                <span className="font-medium text-crit">
                  -{formatMoney(summary.debit_minor, currency)}
                </span>
              </span>
              <span>
                <span className="text-t3">Net: </span>
                <span
                  className={
                    summary.net_minor >= 0 ? "font-medium text-signal" : "font-medium text-crit"
                  }
                >
                  {summary.net_minor >= 0 ? "+" : ""}
                  {formatMoney(summary.net_minor, currency)}
                </span>
              </span>
            </div>
          </div>
        )}

        {error ? (
          <ErrorState message={error} retry={() => void loadTransactions()} />
        ) : loading ? (
          <div className="space-y-2.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : txns.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            body={
              hasActiveFilters
                ? "Try clearing or relaxing one of your active filters."
                : "Upload a PDF, Excel, or CSV bank statement on Imports to populate your canonical ledger."
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-divider text-[11px] uppercase tracking-[0.06em] text-ash">
                  <tr>
                    <th className="py-3 pr-3 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleHeaderSort("date")}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-t1"
                      >
                        <span>Date</span>
                        {sortBy === "date_desc" ? (
                          <ArrowDown className="size-3 text-signal" />
                        ) : sortBy === "date_asc" ? (
                          <ArrowUp className="size-3 text-signal" />
                        ) : (
                          <ArrowUpDown className="size-3 text-t3" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 pr-3 font-medium">Merchant &amp; Narration</th>
                    <th className="py-3 pr-3 font-medium">Account</th>
                    <th className="py-3 pr-3 font-medium">Category</th>
                    <th className="py-3 pr-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => toggleHeaderSort("amount")}
                        className="inline-flex cursor-pointer items-center justify-end gap-1 hover:text-t1"
                      >
                        <span>Amount</span>
                        {sortBy === "amount_desc" ? (
                          <ArrowDown className="size-3 text-signal" />
                        ) : sortBy === "amount_asc" ? (
                          <ArrowUp className="size-3 text-signal" />
                        ) : (
                          <ArrowUpDown className="size-3 text-t3" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {txns.map((t) => (
                    <tr key={t.id} className="t-ui hover:bg-raise/50">
                      <td className="mono py-3.5 pr-3 whitespace-nowrap text-t2">
                        <div>{t.txn_date}</div>
                        {t.txn_time && <div className="text-[11px] text-t3">{t.txn_time}</div>}
                      </td>
                      <td className="py-3.5 pr-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-t1">
                            {t.enrichment_title || t.merchant_clean}
                          </span>
                          {t.enrichment_title && <Badge tone="violet">Enriched</Badge>}
                          {t.transfer_group_id && <Badge tone="iris">Transfer</Badge>}
                          {t.txn_type === "cash_withdrawal" && <Badge tone="med">ATM Cash</Badge>}
                          {t.txn_type === "refund" && <Badge tone="mint">Refund</Badge>}
                          {t.needs_review && <Badge tone="ember">Review</Badge>}
                        </div>
                        <div
                          className="mono mt-1 max-w-md truncate text-[11px] text-t3"
                          title={t.raw_narration}
                        >
                          {t.upi_remark ? `remark:${t.upi_remark} | ` : ""}
                          {t.raw_narration}
                        </div>
                      </td>
                      <td className="py-3.5 pr-3 whitespace-nowrap text-ash">{t.account_name}</td>
                      <td className="py-3.5 pr-3">
                        <div className="w-44">
                          <Select
                            ariaLabel={`Category for ${t.merchant_clean}`}
                            value={t.category_id ? String(t.category_id) : ""}
                            onValueChange={(v) => void changeCategory(t.id, v)}
                            options={catOptions}
                            placeholder="Uncategorized"
                          />
                        </div>
                      </td>
                      <td
                        className={`mono py-3.5 pr-3 text-right text-[13px] font-medium whitespace-nowrap ${
                          t.direction === "credit" ? "text-signal" : "text-crit"
                        }`}
                      >
                        {t.direction === "credit" ? "+" : "-"}
                        {formatMoney(t.amount_minor, currency)}
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Split ${t.merchant_clean}`}
                            title="Split transaction across categories"
                            onClick={() => openSplit(t)}
                          >
                            <Split className="size-3.5 text-t2" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Delete ${t.merchant_clean}`}
                            title="Delete transaction"
                            onClick={() => void deleteTransaction(t.id)}
                          >
                            <Trash2 className="size-3.5 text-crit" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {total > PAGE_SIZE && (
              <div className="mt-4 flex items-center justify-between border-t border-divider pt-4 text-xs">
                <span className="mono text-ash">
                  Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.ceil(total / PAGE_SIZE)}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={offset === 0}
                    onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={offset + PAGE_SIZE >= total}
                    onClick={() => setOffset((o) => o + PAGE_SIZE)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <Sheet
        open={catModalOpen}
        onOpenChange={setCatModalOpen}
        eyebrow="Taxonomy"
        title="Create Custom Category"
        description="Available immediately across Transactions, Merchant Rules, and automated categorization"
      >
        <form onSubmit={createCategory} className="space-y-4">
          <Field label="Category Name">
            <TextInput
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g., Dairy & Milk, Parents Support, Cloud Hosting"
              required
            />
          </Field>
          <Field label="Kind">
            <Select
              ariaLabel="Category kind"
              value={newCatKind}
              onValueChange={(v) => setNewCatKind(v as typeof newCatKind)}
              options={[
                { value: "expense", label: "Expense" },
                { value: "income", label: "Income" },
                { value: "investment", label: "Investment" },
                { value: "transfer", label: "Transfer" },
              ]}
            />
          </Field>
          <div className="flex justify-end gap-2.5 border-t border-divider pt-4">
            <Button type="button" variant="ghost" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create Category
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Quick-Add Manual Transaction Sheet */}
      <Sheet
        open={addOpen}
        onOpenChange={setAddOpen}
        eyebrow="Manual Bookkeeping"
        title="Add Transaction"
        description="Log a cash expense, receipt, transfer, or income entry directly into your ledger"
      >
        <form onSubmit={submitQuickAdd} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Account">
              <Select
                ariaLabel="Transaction account"
                value={addAccountId}
                onValueChange={setAddAccountId}
                options={accounts.map((a) => ({ value: String(a.id), label: a.name }))}
                placeholder="Select account"
              />
            </Field>
            <Field label="Date (YYYY-MM-DD)">
              <TextInput
                className="mono"
                value={addDate}
                onChange={(e) => setAddDate(e.target.value)}
                placeholder="2026-03-31"
                required
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Direction">
              <SegmentedControl
                label="Transaction direction"
                value={addDirection}
                onChange={(v) => {
                  setAddDirection(v);
                  setAddType(v === "credit" ? "income" : "expense");
                }}
                options={[
                  ["debit", "Debit"],
                  ["credit", "Credit"],
                ]}
              />
            </Field>
            <Field label={`Amount (${currency})`}>
              <TextInput
                type="number"
                step="0.01"
                value={addAmount}
                onChange={(e) => setAddAmount(e.target.value)}
                placeholder="450.00"
                required
              />
            </Field>
          </div>

          <Field label="Merchant / Payee">
            <TextInput
              value={addMerchant}
              onChange={(e) => setAddMerchant(e.target.value)}
              placeholder="e.g., Local Grocery Store, Cash Auto, Freelance Client"
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <Select
                ariaLabel="Manual transaction type"
                value={addType}
                onValueChange={(v) => setAddType(v as TransactionItem["txn_type"])}
                options={[
                  { value: "expense", label: "Expense" },
                  { value: "income", label: "Income" },
                  { value: "investment_flow", label: "Investment" },
                  { value: "transfer", label: "Transfer" },
                  { value: "refund", label: "Refund" },
                  { value: "cash_withdrawal", label: "ATM Cash" },
                ]}
              />
            </Field>
            <Field label="Category">
              <Select
                ariaLabel="Manual transaction category"
                value={addCategoryId}
                onValueChange={setAddCategoryId}
                options={catOptions}
                placeholder="Uncategorized"
              />
            </Field>
          </div>

          <Field label="Notes (Optional)">
            <TextInput
              value={addNotes}
              onChange={(e) => setAddNotes(e.target.value)}
              placeholder="Receipt reference or memo"
            />
          </Field>

          {addError && <p className="text-xs text-crit">{addError}</p>}

          <div className="flex justify-end gap-2.5 border-t border-divider pt-4">
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={addSaving}>
              {addSaving ? "Saving..." : "Save Transaction"}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Split Transaction Sheet */}
      <Sheet
        open={splitTxn !== null}
        onOpenChange={(open) => {
          if (!open) setSplitTxn(null);
        }}
        eyebrow="Split Transaction"
        title={splitTxn ? `Split ${splitTxn.merchant_clean}` : "Split Transaction"}
        description={
          splitTxn
            ? `${splitTxn.txn_date} · Original amount ${formatMoney(splitTxn.amount_minor, currency)}`
            : ""
        }
      >
        {splitTxn && (
          <form onSubmit={submitSplit} className="space-y-4">
            <div className="mono flex items-center justify-between rounded-input border border-line bg-abyss px-3.5 py-2.5 text-xs">
              <span className="text-ash">Remaining to allocate</span>
              <span className={splitRemainingMinor === 0 ? "font-medium text-signal" : "font-medium text-crit"}>
                {formatMoney(splitRemainingMinor, currency)}
              </span>
            </div>

            <div className="space-y-3">
              {splitParts.map((part, idx) => (
                <div key={idx} className="space-y-2.5 rounded-card border border-line bg-abyss p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.06em] text-ash">
                    <span>Split #{idx + 1}</span>
                    {splitParts.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setSplitParts((prev) => prev.filter((_, i) => i !== idx))}
                        className="cursor-pointer text-crit hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Field label={`Amount (${currency})`}>
                      <TextInput
                        type="number"
                        step="0.01"
                        value={part.amount}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSplitParts((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, amount: val } : row)),
                          );
                        }}
                        required
                      />
                    </Field>
                    <Field label="Category">
                      <Select
                        ariaLabel={`Split ${idx + 1} category`}
                        value={part.category_id}
                        onValueChange={(v) =>
                          setSplitParts((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, category_id: v } : row)),
                          )
                        }
                        options={catOptions}
                        placeholder="Uncategorized"
                      />
                    </Field>
                  </div>
                  <Field label="Label / Merchant">
                    <TextInput
                      value={part.merchant_clean}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSplitParts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, merchant_clean: val } : row)),
                        );
                      }}
                      placeholder="e.g., Groceries portion"
                    />
                  </Field>
                </div>
              ))}
            </div>

            <Button
              type="button"
              size="sm"
              variant="engraved"
              onClick={() =>
                setSplitParts((prev) => [
                  ...prev,
                  {
                    amount: splitRemainingMinor > 0 ? (splitRemainingMinor / 100).toFixed(2) : "",
                    category_id: "",
                    merchant_clean: splitTxn.merchant_clean,
                    notes: "",
                  },
                ])
              }
            >
              <Plus className="size-3.5" />
              <span>Add Split Line</span>
            </Button>

            {splitError && <p className="text-xs text-crit">{splitError}</p>}

            <div className="flex justify-end gap-2.5 border-t border-divider pt-4">
              <Button type="button" variant="ghost" onClick={() => setSplitTxn(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={splitSaving || splitRemainingMinor !== 0}
              >
                {splitSaving ? "Splitting..." : "Apply Split"}
              </Button>
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
}
