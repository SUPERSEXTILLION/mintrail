import { Terminal } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import type { Range } from "../lib/range";
import { Badge, Button, Sheet, TextInput } from "./kit";

const QUICK_PROMPTS = [
  "Summarize my cash flow and savings rate",
  "Where can I cut recurring spend?",
  "Compare food & dining vs groceries",
];

type Message = { role: "user" | "assistant"; text: string; model?: string };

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
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setQuestion("");
    setLoading(true);
    try {
      const payload =
        "from" in range
          ? { question: trimmed, date_from: range.from, date_to: range.to }
          : { question: trimmed, range: range.preset };
      const res = await api<{ answer: string; model: string }>("/api/v1/advisor/ask", {
        method: "POST",
        body: payload,
      });
      setMessages((prev) => [...prev, { role: "assistant", text: res.answer, model: res.model }]);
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
      eyebrow="Gemini 4 Neon · Vertex ADC"
      title="Ask My Finances"
      description="PII-free aggregated ledger query terminal"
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
              Ask about spending spikes, savings rate, recurring commitments, or category shifts in
              your selected date window.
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
              <div className="mono mb-1 text-[10px] uppercase tracking-[0.06em] text-t3">
                {m.role === "user" ? "$ query" : "> neon"}
              </div>
              <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
              {m.model && (
                <div className="mt-2.5">
                  <Badge tone="mint">{m.model}</Badge>
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="mono text-xs text-lime">&gt; analyzing aggregated ledger metrics...</div>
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
            placeholder="Ask about spending or cash flow..."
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
