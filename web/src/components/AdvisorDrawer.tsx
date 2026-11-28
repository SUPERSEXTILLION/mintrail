import { Sparkles } from "lucide-react";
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
      title="Ask My Finances"
      description="Powered by Gemini 4 Neon over PII-free aggregated SQL metrics"
    >
      <div className="flex h-full flex-col gap-4">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => ask(p)}
              className="cursor-pointer rounded-pill border border-line bg-raise px-2.5 py-1 text-left text-[11px] text-t2 transition-colors hover:border-iris hover:text-t1"
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto pr-1">
          {messages.length === 0 && (
            <div className="rounded-card border border-line bg-void p-4 text-xs text-t3">
              <div className="mb-1.5 flex items-center gap-1.5 font-medium text-violet">
                <Sparkles className="size-3.5" />
                <span>Ready for your selected date window</span>
              </div>
              Ask about spending spikes, savings rate, recurring commitments, or category shifts.
            </div>
          )}
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={
                m.role === "user"
                  ? "ml-8 rounded-card bg-iris/15 p-3 text-xs text-t1"
                  : "mr-4 rounded-card border border-line bg-void p-3 text-xs text-t1"
              }
            >
              <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
              {m.model && (
                <div className="mt-2">
                  <Badge tone="violet">{m.model}</Badge>
                </div>
              )}
            </div>
          ))}
          {loading && <div className="text-xs text-t3">Analyzing ledger with Gemini 4 Neon...</div>}
        </div>

        <form
          className="flex gap-2 border-t border-line pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
        >
          <TextInput
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about your spending or cash flow..."
            aria-label="Ask My Finances"
          />
          <Button variant="primary" type="submit" disabled={loading || !question.trim()}>
            Ask
          </Button>
        </form>
      </div>
    </Sheet>
  );
}
