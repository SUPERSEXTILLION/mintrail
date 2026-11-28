import { ArrowUp, CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isFixtureMode } from "../dev/fixtures";
import { api } from "../lib/api";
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
        const res = await api<{ answer: string }>("/api/v1/advisor/ask", {
          method: "POST",
          body: payload,
        });
        updateAssistantMsg(asstMsgId, (m) => ({
          ...m,
          text: res.answer,
          streaming: false,
          tools: [{ id: "f1", name: "get_spending_summary", status: "done", result: "Fixture ledger" }],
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
