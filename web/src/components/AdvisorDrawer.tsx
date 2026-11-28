import { Database, Terminal } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import type { Range } from "../lib/range";
import { Button, Sheet, TextInput } from "./kit";

const QUICK_PROMPTS = [
  "Where is my major spend across all time?",
  "Summarize my monthly cash flow and savings rate",
  "List my top 5 largest expenses and recurring bills",
];

type Message = { role: "user" | "assistant"; text: string; toolsUsed?: string[] };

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

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    const historyPayload = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setQuestion("");
    setLoading(true);
    try {
      const payload =
        "from" in range
          ? { question: trimmed, date_from: range.from, date_to: range.to, history: historyPayload }
          : { question: trimmed, range: range.preset, history: historyPayload };
      const res = await api<{ answer: string; tools_used?: string[] }>("/api/v1/advisor/ask", {
        method: "POST",
        body: payload,
      });
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: res.answer, toolsUsed: res.tools_used },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: err instanceof Error ? err.message : "Failed to query advisor" },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="AI Financial Assistant"
      title="Ask My Finances"
      description="Live read-only query access across your entire ledger, accounts, and recurring bills"
    >
      <div className="flex h-full flex-col gap-4">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => ask(p)}
              className="t-ui cursor-pointer rounded-pill border border-circuit bg-card px-3 py-1 text-left text-[11px] text-moss-80 hover:border-signal hover:text-t1"
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto pr-1">
          {messages.length === 0 && (
            <div className="rounded-card border border-circuit bg-abyss p-4 text-xs text-t2">
              <div className="mono mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[0.06em] text-lime">
                <Terminal className="size-3.5" />
                <span>session://ready</span>
              </div>
              Ask about spending breakdowns across any month or financial year, top merchants,
              account balances, or recurring commitments.
            </div>
          )}
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={
                m.role === "user"
                  ? "ml-6 rounded-card border border-signal/40 bg-card p-3.5 text-xs text-chalk"
                  : "mr-3 rounded-card border border-circuit bg-abyss p-3.5 text-xs text-t1"
              }
            >
              <div className="mono mb-1 flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.06em] text-t3">
                <span>{m.role === "user" ? "$ query" : "> assistant"}</span>
                {m.toolsUsed && m.toolsUsed.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-moss-70">
                    <Database className="size-2.5 text-signal" />
                    {m.toolsUsed.length} {m.toolsUsed.length === 1 ? "query" : "queries"}
                  </span>
                )}
              </div>
              <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
            </div>
          ))}
          {loading && (
            <div className="mono text-xs text-lime">&gt; querying ledger and analyzing metrics...</div>
          )}
        </div>

        <form
          className="flex gap-2 border-t border-divider pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
        >
          <TextInput
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about spending, merchants, or cash flow..."
            aria-label="Ask My Finances"
          />
          <Button variant="primary" type="submit" disabled={loading || !question.trim()}>
            Run
          </Button>
        </form>
      </div>
    </Sheet>
  );
}
