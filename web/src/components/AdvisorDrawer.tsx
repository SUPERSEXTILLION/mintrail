import { ArrowUp, CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  FIXTURE_ACCOUNTS,
  FIXTURE_OVERVIEW,
  FIXTURE_RECURRING,
  FIXTURE_REPORTS,
  FIXTURE_TRANSACTIONS,
  isFixtureMode,
} from "../dev/fixtures";
import { formatMoney } from "../lib/format";
import type { Range } from "../lib/range";
import AgUiBlocks, { type AgUiBlock } from "./AgUiBlocks";
import { Button, MintrailLogoMark, Modal, TextInput } from "./kit";
import MarkdownMessage from "./MarkdownMessage";

const QUICK_PROMPTS = [
  "Where is my major spend across all time?",
  "Show my monthly cash flow breakdown",
  "List my largest expenses and recurring bills",
  "Give me a breakdown of all my accounts and net worth",
];

type ToolTrace = {
  id: string;
  name: string;
  status: "running" | "done";
  result?: string;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  tools?: ToolTrace[];
  blocks?: AgUiBlock[];
  streaming?: boolean;
};

const TOOL_LABELS: Record<string, string> = {
  get_data_coverage: "Vault coverage",
  get_spending_summary: "Spending summary",
  get_monthly_breakdown: "Monthly cash flow",
  search_transactions: "Transaction search",
  list_accounts: "Accounts & wealth",
  list_recurring_commitments: "Recurring bills",
};

export default function AdvisorDrawer({
  open,
  onOpenChange,
  range,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  range: Range;
}) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!open && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, [open]);

  const updateAssistantMsg = (msgId: string, updater: (m: Message) => Message) => {
    setMessages((prev) => prev.map((m) => (m.id === msgId ? updater(m) : m)));
  };

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;

    const historyPayload = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
    const userMsgId = `u-${Date.now()}`;
    const asstMsgId = `a-${Date.now() + 1}`;

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", text: trimmed },
      { id: asstMsgId, role: "assistant", text: "", tools: [], blocks: [], streaming: true },
    ]);
    setQuestion("");
    setLoading(true);

    const payload =
      "from" in range
        ? { question: trimmed, date_from: range.from, date_to: range.to, history: historyPayload }
        : { question: trimmed, range: range.preset, history: historyPayload };

    try {
      if (isFixtureMode()) {
        const ql = trimmed.toLowerCase();
        const blocks: AgUiBlock[] = [];
        const tools: ToolTrace[] = [];
        let answer = "";

        if (ql.includes("account") || ql.includes("net worth") || ql.includes("wealth")) {
          tools.push({ id: "f1", name: "list_accounts", status: "done", result: "14 accounts" });
          blocks.push({
            kind: "accounts_grid",
            title: "Unified Multi-Currency Balance Sheet",
            net_worth: formatMoney(FIXTURE_ACCOUNTS.summary.net_worth_minor, "INR"),
            accounts: FIXTURE_ACCOUNTS.items.slice(0, 8).map((a) => ({
              id: a.id,
              name: a.name,
              kind: a.kind,
              institution: a.institution,
              is_liability: a.is_liability,
              balance: formatMoney(a.converted_balance_minor ?? a.current_balance_minor, "INR"),
            })),
          });
          answer =
            "### Net Worth Breakdown\n\n- **Total Assets:** ₹18.37L across Indian banks, FDs, RDs, EPF, 24K Gold, Chits, US ETFs (`USD`), and BTC (`USD`)\n- **Total Liabilities:** ₹82.26K (`4.5%` debt-to-asset ratio)\n- **Net Worth:** **₹17.55L** (multi-currency USD holdings converted automatically at `1 USD = 84.50 INR`).";
        } else if (ql.includes("monthly") || ql.includes("cash flow")) {
          tools.push(
            { id: "f1", name: "get_data_coverage", status: "done", result: "12 months" },
            { id: "f2", name: "get_monthly_breakdown", status: "done", result: "6 months" },
          );
          blocks.push({
            kind: "monthly_chart",
            title: "Monthly Cash Flow",
            subtitle: "2025-10 to 2026-03",
            points: FIXTURE_REPORTS.money_in_out.map((m) => ({
              month: m.month,
              inflow_minor: m.inflow_minor,
              spend_minor: m.outflow_minor,
              net_minor: m.net_minor,
            })),
          });
          answer =
            "### Monthly Cash Flow Summary\n\nYour savings rate averaged **58.5%** over the last 6 months, peaking at **63.8%** in February 2026 as discretionary outflows dropped to ₹32.9K while inflow stayed steady around ₹91K/mo.";
        } else if (ql.includes("recurring") || ql.includes("bill") || ql.includes("largest")) {
          tools.push(
            { id: "f1", name: "list_recurring_commitments", status: "done", result: "6 active" },
            { id: "f2", name: "search_transactions", status: "done", result: "Top ledger entries" },
          );
          blocks.push({
            kind: "recurring_list",
            title: "Active Recurring Commitments",
            subtitle: `Monthly fixed outflow ${formatMoney(FIXTURE_RECURRING.monthly_commitment_minor, "INR")}`,
            items: FIXTURE_RECURRING.items.map((r) => ({
              merchant: r.merchant_clean,
              category: r.category_name,
              direction: r.direction,
              cadence: r.cadence,
              typical_amount: formatMoney(r.typical_amount_minor, "INR"),
              price_changed: r.price_changed,
            })),
          });
          blocks.push({
            kind: "transactions_table",
            title: "Recent Notable Transactions",
            rows: FIXTURE_TRANSACTIONS.slice(0, 5).map((t) => ({
              date: t.txn_date,
              merchant: t.enrichment_title || t.merchant_clean,
              category: t.category_name,
              account: t.account_name,
              direction: t.direction,
              amount: formatMoney(t.amount_minor, "INR"),
            })),
          });
          answer =
            "### Commitments & Alerts\n\n- **Fixed Monthly Outflows:** **₹21,584/mo** across SBI RD, Course EMI, LIC, Utilities, and AI Subscriptions.\n- **Price Increase Flag:** `Claude AI Subscription` increased from ₹1,850 to ₹2,147.31 on the latest cycle.";
        } else {
          tools.push(
            { id: "f1", name: "get_spending_summary", status: "done", result: "March 2026" },
            { id: "f2", name: "get_data_coverage", status: "done", result: "184 txns" },
          );
          const totalSpend = FIXTURE_OVERVIEW.categories.reduce((acc, c) => acc + c.amount_minor, 0) || 1;
          blocks.push({
            kind: "kpi_grid",
            title: "Financial Summary (March 2026)",
            items: [
              { label: "Total Inflow", value: formatMoney(FIXTURE_OVERVIEW.kpis.inflow_minor, "INR"), tone: "positive" },
              { label: "True Spend", value: formatMoney(FIXTURE_OVERVIEW.kpis.true_spend_minor, "INR"), tone: "negative" },
              { label: "Net Savings", value: formatMoney(FIXTURE_OVERVIEW.kpis.net_savings_minor, "INR"), sub: "61.9% rate", tone: "highlight" },
              { label: "Invested", value: formatMoney(FIXTURE_OVERVIEW.kpis.investments_minor, "INR") },
            ],
          });
          blocks.push({
            kind: "category_bars",
            title: "Top Spend Categories",
            subtitle: "Excluding internal transfers",
            items: FIXTURE_OVERVIEW.categories.map((c) => ({
              name: c.name,
              amount_minor: c.amount_minor,
              formatted: formatMoney(c.amount_minor, "INR"),
              pct: Math.round((c.amount_minor / totalSpend) * 100),
              count: c.count,
              color_token: c.color_token,
            })),
          });
          answer =
            "### Key Insights\n\nYour March savings rate improved to **61.9%** (`+5.0 pts` vs prior month). **Food & Dining** (₹8,120) and **Groceries** (₹6,480) accounted for half of discretionary spend, while ₹22,000 went directly into RD, Gold, and Chit investments.";
        }

        await new Promise((r) => setTimeout(r, 220));
        updateAssistantMsg(asstMsgId, (m) => ({
          ...m,
          text: answer,
          blocks,
          tools,
          streaming: false,
        }));
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const resp = await fetch("/api/v1/advisor/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        credentials: "include",
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        let errText = `Request failed (${resp.status})`;
        try {
          const data = await resp.json();
          if (data?.detail) errText = String(data.detail);
        } catch {
          // ignore
        }
        throw new Error(errText);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const dataLines = frame
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trim());
          if (!dataLines.length) continue;

          let ev: Record<string, unknown>;
          try {
            ev = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
          } catch {
            continue;
          }

          const evType = String(ev.type || "");
          if (evType === "TOOL_CALL_START") {
            const tcId = String(ev.toolCallId || Math.random());
            const tcName = String(ev.toolCallName || "query");
            updateAssistantMsg(asstMsgId, (m) => ({
              ...m,
              tools: [...(m.tools || []), { id: tcId, name: tcName, status: "running" }],
            }));
          } else if (evType === "TOOL_CALL_END") {
            const tcId = String(ev.toolCallId || "");
            updateAssistantMsg(asstMsgId, (m) => ({
              ...m,
              tools: (m.tools || []).map((t) => (t.id === tcId ? { ...t, status: "done" } : t)),
            }));
          } else if (evType === "TOOL_CALL_RESULT") {
            const tcId = String(ev.toolCallId || "");
            const content = String(ev.content || "");
            updateAssistantMsg(asstMsgId, (m) => ({
              ...m,
              tools: (m.tools || []).map((t) =>
                t.id === tcId ? { ...t, status: "done", result: content } : t,
              ),
            }));
          } else if (evType === "CUSTOM" && ev.name === "agui.component" && ev.value) {
            const block = ev.value as AgUiBlock;
            updateAssistantMsg(asstMsgId, (m) => ({
              ...m,
              blocks: [...(m.blocks || []), block],
            }));
          } else if (evType === "TEXT_MESSAGE_CONTENT") {
            const delta = String(ev.delta || "");
            updateAssistantMsg(asstMsgId, (m) => ({ ...m, text: m.text + delta }));
          } else if (evType === "RUN_ERROR") {
            const errMsg = String(ev.message || "AI assistant error");
            updateAssistantMsg(asstMsgId, (m) => ({ ...m, text: errMsg, streaming: false }));
          } else if (evType === "RUN_FINISHED") {
            updateAssistantMsg(asstMsgId, (m) => ({ ...m, streaming: false }));
          }
        }
      }

      updateAssistantMsg(asstMsgId, (m) => ({ ...m, streaming: false }));
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        updateAssistantMsg(asstMsgId, (m) => ({ ...m, streaming: false }));
      } else {
        updateAssistantMsg(asstMsgId, (m) => ({
          ...m,
          text: err instanceof Error ? err.message : "Failed to query assistant",
          streaming: false,
        }));
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="AI Financial Assistant · AG-UI"
      title="Ask Mintrail"
      description="Interactive visual analysis with live read-only queries across your entire vault"
      headerAction={
        messages.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={() => setMessages([])}
          >
            <RotateCcw className="size-3.5" />
            <span>New chat</span>
          </Button>
        ) : undefined
      }
    >
      {/* Scrollable conversation stage */}
      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
            <div className="mb-4 grid size-12 place-items-center rounded-card border border-circuit bg-abyss">
              <MintrailLogoMark className="size-7" />
            </div>
            <h3 className="display text-xl font-medium text-t1 sm:text-2xl">
              Ask anything about your finances
            </h3>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-t2">
              Query your full ledger, monthly cash flows, category breakdowns, recurring bills, and
              net-worth accounts. Charts, KPI cards, and transaction tables render live inline.
            </p>
            <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-2">
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => ask(p)}
                  className="t-ui cursor-pointer rounded-card border border-line bg-card px-4 py-3 text-left text-xs text-t1 hover:border-signal hover:bg-raise"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={
                  m.role === "user"
                    ? "ml-auto max-w-[82%] rounded-card border border-signal/40 bg-card px-4 py-3 text-chalk"
                    : "space-y-3.5 rounded-card border border-circuit bg-abyss p-5"
                }
              >
                <div className="mono mb-1.5 flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.06em] text-t3">
                  <span>{m.role === "user" ? "You" : "Mintrail Assistant"}</span>
                  {m.streaming && (
                    <span className="inline-flex items-center gap-1 text-lime">
                      <Loader2 className="size-3 animate-spin" />
                      live
                    </span>
                  )}
                </div>

                {m.role === "user" ? (
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-chalk">{m.text}</p>
                ) : (
                  <>
                    {/* Live AG-UI tool execution strip */}
                    {m.tools && m.tools.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.tools.map((t) => (
                          <span
                            key={t.id}
                            title={t.result || t.name}
                            className="mono inline-flex items-center gap-1.5 rounded-pill border border-line bg-card px-2.5 py-0.5 text-[10px] text-t2"
                          >
                            {t.status === "running" ? (
                              <Loader2 className="size-2.5 animate-spin text-lime" />
                            ) : (
                              <CheckCircle2 className="size-2.5 text-signal" />
                            )}
                            <span>{TOOL_LABELS[t.name] || t.name}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* AG-UI Generative Visual Components */}
                    {m.blocks && m.blocks.length > 0 && <AgUiBlocks blocks={m.blocks} />}

                    {/* Rendered GFM Markdown narrative */}
                    {m.text ? (
                      <MarkdownMessage content={m.text} />
                    ) : (
                      m.streaming && (
                        <div className="mono text-xs text-lime">
                          &gt; querying vault and synthesizing response...
                        </div>
                      )
                    )}
                  </>
                )}
              </div>
            ))}
            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Bottom centered conversational composer */}
      <div className="border-t border-divider bg-raise/50 px-5 py-4 sm:px-8">
        <form
          className="mx-auto flex max-w-3xl items-center gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
        >
          <TextInput
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about your spending, top merchants, monthly cash flow, or accounts..."
            aria-label="Ask Mintrail"
            className="h-11 flex-1 rounded-pill px-4"
          />
          <Button
            variant="accent"
            size="lg"
            type="submit"
            disabled={loading || !question.trim()}
            className="shrink-0 px-5"
          >
            <span>Ask</span>
            <ArrowUp className="size-4" />
          </Button>
        </form>
      </div>
    </Modal>
  );
}
