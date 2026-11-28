import { Download, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useSession } from "../app/session";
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
} from "../components/kit";
import { api } from "../lib/api";
import { formatMoney } from "../lib/format";
import type { CategoryItem, TransactionItem } from "../lib/types";

export default function TransactionsPage() {
  const { me } = useSession();
  const [txns, setTxns] = useState<TransactionItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatKind, setNewCatKind] = useState<"expense" | "income" | "transfer" | "investment">("expense");

  const currency = me?.default_currency || "INR";

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (typeFilter !== "all") params.set("txn_type", typeFilter);
      const [tRes, cRes] = await Promise.all([
        api<{ items: TransactionItem[] }>(`/api/v1/transactions?${params.toString()}`),
        api<{ items: CategoryItem[] }>("/api/v1/categories"),
      ]);
      setTxns(tRes.items);
      setCategories(cRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeFilter]);

  const changeCategory = async (txnId: number, categoryIdStr: string) => {
    const cid = Number(categoryIdStr);
    await api(`/api/v1/transactions/${txnId}`, {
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
              category_name: cat?.name || t.category_name,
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
    await load();
  };

  const catOptions = categories.map((c) => ({ value: String(c.id), label: c.name }));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Canonical Ledger · Enriched"
        title="Transactions"
        subtitle="Bank and credit card ledger with CRED/PhonePe enrichment, UTR deduplication, and inline tagging"
        actions={
          <>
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
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <form
            className="flex min-w-[220px] flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void load();
            }}
          >
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant, UPI remark, narration, CRED item..."
              aria-label="Search transactions"
            />
            <Button type="submit" variant="engraved" size="md">
              Search
            </Button>
          </form>
          <div className="w-48">
            <Select
              ariaLabel="Filter by transaction type"
              value={typeFilter}
              onValueChange={setTypeFilter}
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
        </div>

        {error ? (
          <ErrorState message={error} retry={() => void load()} />
        ) : loading ? (
          <div className="space-y-2.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : txns.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            body="Upload a PDF, Excel, or CSV bank statement on Imports to populate your canonical ledger."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-divider text-[11px] uppercase tracking-[0.06em] text-ash">
                <tr>
                  <th className="py-3 pr-3 font-medium">Date</th>
                  <th className="py-3 pr-3 font-medium">Merchant &amp; Narration</th>
                  <th className="py-3 pr-3 font-medium">Account</th>
                  <th className="py-3 pr-3 font-medium">Category</th>
                  <th className="py-3 text-right font-medium">Amount</th>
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
                      className={`mono py-3.5 text-right text-[13px] font-medium whitespace-nowrap ${
                        t.direction === "credit" ? "text-signal" : "text-chalk"
                      }`}
                    >
                      {t.direction === "credit" ? "+" : "-"}
                      {formatMoney(t.amount_minor, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Sheet
        open={catModalOpen}
        onOpenChange={setCatModalOpen}
        eyebrow="Taxonomy"
        title="Create Custom Category"
        description="Available immediately across Transactions, Merchant Rules, and Gemini 4 categorization"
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
    </div>
  );
}
