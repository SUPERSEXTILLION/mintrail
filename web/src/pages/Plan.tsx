import { Flame, Plus, Target, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
} from "../components/kit";
import { api } from "../lib/api";
import { colorVar, formatCompactMoney, formatMoney } from "../lib/format";
import type { AccountItem, CategoryItem, PlanOverviewData } from "../lib/types";

function FireTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: { dataKey?: string; value?: number }[];
  label?: string;
  currency: string;
}) {
  if (!active || !payload?.length) return null;
  const map = new Map(payload.map((p) => [p.dataKey, Number(p.value ?? 0)]));
  return (
    <div className="rounded-input border border-circuit bg-ground px-3.5 py-2.5 text-xs shadow-[var(--shadow-pop)]">
      <div className="mono mb-1.5 text-[11px] text-moss-70">Year {label}</div>
      <div className="space-y-1 mono text-[11px]">
        <div className="flex items-center justify-between gap-5">
          <span className="text-t1">Projected Corpus</span>
          <span className="font-medium text-signal">
            {formatCompactMoney(map.get("corpus_minor") ?? 0, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-t2">Total Contributed</span>
          <span className="text-lime">
            {formatCompactMoney(map.get("contributed_minor") ?? 0, currency)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function PlanPage() {
  const { me } = useSession();
  const [data, setData] = useState<PlanOverviewData | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Budget modal state
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [budgetCatId, setBudgetCatId] = useState("");
  const [budgetLimit, setBudgetLimit] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);

  // Goal modal state
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalName, setGoalName] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalCurrent, setGoalCurrent] = useState("");
  const [goalMonthly, setGoalMonthly] = useState("");
  const [goalDate, setGoalDate] = useState("");
  const [goalAccountId, setGoalAccountId] = useState("none");
  const [savingGoal, setSavingGoal] = useState(false);

  // Interactive FIRE & Wealth Projection Simulator controls
  const [monthlySipMajor, setMonthlySipMajor] = useState(35000);
  const [annualReturnPct, setAnnualReturnPct] = useState(11);
  const [inflationPct, setInflationPct] = useState(6);
  const [swrPct, setSwrPct] = useState(4);
  const [horizonYears, setHorizonYears] = useState(15);

  const currency = me?.default_currency || "INR";

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [planRes, catRes, acctRes] = await Promise.all([
        api<PlanOverviewData>("/api/v1/plan/overview"),
        api<{ items: CategoryItem[] }>("/api/v1/categories"),
        api<{ items: AccountItem[] }>("/api/v1/accounts"),
      ]);
      setData(planRes);
      setCategories(catRes.items.filter((c) => c.kind === "expense"));
      setAccounts(acctRes.items.filter((a) => !a.is_liability));

      if (planRes.fire_baseline.avg_monthly_savings_minor > 0) {
        setMonthlySipMajor(Math.round(planRes.fire_baseline.avg_monthly_savings_minor / 100));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load financial plan");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const projection = useMemo(() => {
    const startNw = Math.max(0, data?.fire_baseline.current_net_worth_minor ?? 0);
    const annualSpend = Math.max(360000_00, data?.fire_baseline.annual_spend_minor || 360000_00);
    const realRate = Math.max(0.005, (1 + annualReturnPct / 100) / (1 + inflationPct / 100) - 1);
    const monthlyReal = realRate / 12;
    const monthlySipMinor = Math.max(0, monthlySipMajor) * 100;
    const fireTargetMinor = Math.round(annualSpend / Math.max(0.02, swrPct / 100));

    const points: { year: number; corpus_minor: number; contributed_minor: number }[] = [];
    let corpus = startNw;
    let contributed = startNw;
    let fiYear: number | null = corpus >= fireTargetMinor ? 0 : null;
    const baseYear = new Date().getFullYear();

    for (let y = 0; y <= horizonYears; y++) {
      points.push({
        year: baseYear + y,
        corpus_minor: Math.round(corpus),
        contributed_minor: Math.round(contributed),
      });
      if (fiYear === null && corpus >= fireTargetMinor) {
        fiYear = y;
      }
      for (let m = 0; m < 12; m++) {
        corpus = corpus * (1 + monthlyReal) + monthlySipMinor;
        contributed += monthlySipMinor;
      }
    }

    const endCorpus = points[points.length - 1]?.corpus_minor ?? startNw;
    const passiveMonthlyMinor = Math.round((endCorpus * (swrPct / 100)) / 12);
    return { points, fireTargetMinor, fiYear, endCorpus, passiveMonthlyMinor, realRatePct: realRate * 100 };
  }, [data, monthlySipMajor, annualReturnPct, inflationPct, swrPct, horizonYears]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!budgetCatId || !budgetLimit) return;
    setSavingBudget(true);
    try {
      await api("/api/v1/plan/budgets", {
        method: "POST",
        body: {
          category_id: Number(budgetCatId),
          monthly_limit_minor: Math.round(Number(budgetLimit) * 100),
          alert_threshold_pct: 80,
        },
      });
      setBudgetOpen(false);
      setBudgetCatId("");
      setBudgetLimit("");
      await load();
    } finally {
      setSavingBudget(false);
    }
  };

  const handleDeleteBudget = async (id: number) => {
    await api(`/api/v1/plan/budgets/${id}`, { method: "DELETE" });
    await load();
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalName.trim() || !goalTarget) return;
    setSavingGoal(true);
    try {
      await api("/api/v1/plan/goals", {
        method: "POST",
        body: {
          name: goalName.trim(),
          target_minor: Math.round(Number(goalTarget) * 100),
          current_minor: goalCurrent ? Math.round(Number(goalCurrent) * 100) : 0,
          monthly_contribution_minor: goalMonthly ? Math.round(Number(goalMonthly) * 100) : 0,
          target_date: goalDate.trim() || null,
          linked_account_id: goalAccountId !== "none" ? Number(goalAccountId) : null,
        },
      });
      setGoalOpen(false);
      setGoalName("");
      setGoalTarget("");
      setGoalCurrent("");
      setGoalMonthly("");
      setGoalDate("");
      setGoalAccountId("none");
      await load();
    } finally {
      setSavingGoal(false);
    }
  };

  const handleDeleteGoal = async (id: number) => {
    await api(`/api/v1/plan/goals/${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Financial Planning · Budgets, Goals & FIRE"
        title="Wealth Plan"
        subtitle="Set monthly spending guardrails, track milestone goals, and simulate inflation-adjusted financial independence"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => setBudgetOpen(true)}>
              <Plus className="size-3.5" />
              <span>Set Budget</span>
            </Button>
            <Button variant="accent" size="sm" onClick={() => setGoalOpen(true)}>
              <Target className="size-3.5" />
              <span>New Goal</span>
            </Button>
          </div>
        }
      />

      {error ? (
        <ErrorState message={error} retry={() => void load()} />
      ) : loading || !data ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-80" />
        </div>
      ) : (
        <>
          {/* Plan Summary Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label={`Budgeted (${data.month})`}
              valueMinor={data.budget_summary.total_budgeted_minor}
              currency={currency}
              dotColor="var(--color-lime)"
              note={`${formatCompactMoney(data.budget_summary.total_spent_minor, currency)} spent · Day ${data.days_elapsed}/${data.days_in_month}`}
            />
            <KpiCard
              label="Active Goals"
              valueMinor={data.goals.reduce((s, g) => s + g.current_minor, 0)}
              currency={currency}
              dotColor="var(--color-signal)"
              note={`${data.goals.length} goals · target ${formatCompactMoney(data.goals.reduce((s, g) => s + g.target_minor, 0), currency)}`}
            />
            <KpiCard
              label={`FIRE Target (${Math.round(100 / Math.max(1, swrPct))}x)`}
              valueMinor={projection.fireTargetMinor}
              currency={currency}
              highlight
              note={
                projection.fiYear !== null
                  ? `Reachable in ~${projection.fiYear} yrs`
                  : `Beyond ${horizonYears}-yr horizon`
              }
            />
            <KpiCard
              label={`Projected (${horizonYears} yrs, Real)`}
              valueMinor={projection.endCorpus}
              currency={currency}
              dotColor="var(--color-cat-iris)"
              note={`~${formatCompactMoney(projection.passiveMonthlyMinor, currency)}/mo at ${swrPct}% SWR`}
            />
          </div>

          {/* Interactive FIRE & Wealth Projection Simulator */}
          <Card
            eyebrow="Monte-Style Real Return Projection"
            title="Wealth & Financial Independence Simulator"
            subtitle={`Inflation-adjusted trajectory (${projection.realRatePct.toFixed(1)}% real return) starting from your live net worth`}
            action={
              <Badge tone={projection.fiYear !== null ? "mint" : "info"}>
                <Flame className="size-3" />
                <span>
                  {projection.fiYear !== null
                    ? `FI in ${projection.fiYear} yrs`
                    : `${horizonYears}-yr Projection`}
                </span>
              </Badge>
            }
          >
            <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
              <div className="space-y-4 rounded-card border border-line bg-abyss p-4">
                <Field label={`Monthly SIP / Investment (${currency})`}>
                  <TextInput
                    type="number"
                    min={0}
                    step={1000}
                    value={String(monthlySipMajor)}
                    onChange={(e) => setMonthlySipMajor(Math.max(0, Number(e.target.value) || 0))}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Return (% p.a.)">
                    <TextInput
                      type="number"
                      min={1}
                      max={30}
                      step={0.5}
                      value={String(annualReturnPct)}
                      onChange={(e) => setAnnualReturnPct(Number(e.target.value) || 0)}
                    />
                  </Field>
                  <Field label="Inflation (% p.a.)">
                    <TextInput
                      type="number"
                      min={0}
                      max={15}
                      step={0.5}
                      value={String(inflationPct)}
                      onChange={(e) => setInflationPct(Number(e.target.value) || 0)}
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Withdrawal (SWR %)">
                    <TextInput
                      type="number"
                      min={2}
                      max={8}
                      step={0.25}
                      value={String(swrPct)}
                      onChange={(e) => setSwrPct(Math.max(2, Number(e.target.value) || 4))}
                    />
                  </Field>
                  <Field label="Horizon (Years)">
                    <TextInput
                      type="number"
                      min={5}
                      max={40}
                      step={1}
                      value={String(horizonYears)}
                      onChange={(e) =>
                        setHorizonYears(Math.min(40, Math.max(5, Number(e.target.value) || 15)))
                      }
                    />
                  </Field>
                </div>
                <div className="mono border-t border-divider pt-3 text-[11px] text-t3 space-y-1">
                  <div className="flex justify-between">
                    <span>Starting Net Worth</span>
                    <span className="text-t1">
                      {formatCompactMoney(data.fire_baseline.current_net_worth_minor, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Avg Monthly Savings</span>
                    <span className="text-signal">
                      {formatCompactMoney(data.fire_baseline.avg_monthly_savings_minor, currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={projection.points} margin={{ top: 12, right: 14, left: 4, bottom: 0 }}>
                    <defs>
                      <linearGradient id="mintrailFireGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-signal)" stopOpacity={0.34} />
                        <stop offset="95%" stopColor="var(--color-signal)" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                    <XAxis
                      dataKey="year"
                      tick={{ fill: "var(--color-ash)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                      axisLine={{ stroke: "var(--color-line)" }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "var(--color-ash)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                      axisLine={false}
                      tickLine={false}
                      width={64}
                      tickFormatter={(v) => formatCompactMoney(Number(v), currency)}
                    />
                    <Tooltip
                      wrapperStyle={{ zIndex: 30, outline: "none" }}
                      content={<FireTooltip currency={currency} />}
                    />
                    <ReferenceLine
                      y={projection.fireTargetMinor}
                      stroke="var(--color-lime)"
                      strokeDasharray="5 5"
                      label={{
                        value: `FIRE ${formatCompactMoney(projection.fireTargetMinor, currency)}`,
                        position: "insideTopRight",
                        fill: "var(--color-lime)",
                        fontSize: 10,
                        fontFamily: "var(--font-mono)",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="corpus_minor"
                      stroke="var(--color-signal)"
                      strokeWidth={2.2}
                      fill="url(#mintrailFireGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="contributed_minor"
                      stroke="var(--color-ash)"
                      strokeWidth={1.3}
                      strokeDasharray="4 4"
                      fill="none"
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </Card>

          {/* Two-column: Monthly Category Budgets + Financial Goals */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card
              eyebrow={`Guardrails · ${data.month}`}
              title="Monthly Category Budgets"
              subtitle="Live month-to-date spend against your category caps"
              action={
                <Button size="sm" variant="ghost" onClick={() => setBudgetOpen(true)}>
                  <Plus className="size-3.5" />
                  <span>Add</span>
                </Button>
              }
            >
              {data.budgets.length === 0 ? (
                <EmptyState
                  title="No budgets configured"
                  body="Set monthly category caps (e.g. Food & Dining, Shopping, Travel) to track spend velocity and month-end projections."
                  action={
                    <Button variant="primary" size="sm" onClick={() => setBudgetOpen(true)}>
                      Create first budget
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {data.budgets.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-card border border-line bg-abyss p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="size-2.5 shrink-0 rounded-pill"
                            style={{ background: colorVar(b.color_token) }}
                          />
                          <span className="truncate text-xs font-medium text-t1">{b.category_name}</span>
                          <Badge
                            tone={
                              b.status === "over" ? "crit" : b.status === "warning" ? "ember" : "mint"
                            }
                          >
                            {b.pct_used}%
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="mono text-xs text-t1">
                            {formatCompactMoney(b.spent_minor, currency)}{" "}
                            <span className="text-t3">
                              / {formatCompactMoney(b.monthly_limit_minor, currency)}
                            </span>
                          </span>
                          <button
                            type="button"
                            aria-label={`Delete ${b.category_name} budget`}
                            onClick={() => void handleDeleteBudget(b.id)}
                            className="cursor-pointer rounded p-1 text-t3 hover:text-crit"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-pill bg-ground">
                        <div
                          className="h-full rounded-pill transition-[width] duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(3, b.pct_used))}%`,
                            background:
                              b.status === "over"
                                ? "var(--color-crit)"
                                : b.status === "warning"
                                  ? "var(--color-med)"
                                  : "var(--color-signal)",
                          }}
                        />
                      </div>
                      <div className="mono flex items-center justify-between text-[11px] text-t3">
                        <span>
                          {b.remaining_minor >= 0
                            ? `${formatMoney(b.remaining_minor, currency)} left`
                            : `Over by ${formatMoney(Math.abs(b.remaining_minor), currency)}`}
                        </span>
                        <span>Pace: {formatCompactMoney(b.projected_minor, currency)}/mo</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              eyebrow="Milestones"
              title="Wealth & Savings Goals"
              subtitle="Link any goal to a tracked account or update manually"
              action={
                <Button size="sm" variant="ghost" onClick={() => setGoalOpen(true)}>
                  <Plus className="size-3.5" />
                  <span>Add</span>
                </Button>
              }
            >
              {data.goals.length === 0 ? (
                <EmptyState
                  title="No financial goals yet"
                  body="Track an Emergency Fund, House Down Payment, Car Fund, or FIRE corpus with target dates and required monthly SIP."
                  action={
                    <Button variant="primary" size="sm" onClick={() => setGoalOpen(true)}>
                      Add first goal
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {data.goals.map((g) => (
                    <div
                      key={g.id}
                      className="rounded-card border border-line bg-abyss p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-t1">{g.name}</span>
                            <Badge tone={g.pct_complete >= 100 ? "mint" : "info"}>
                              {g.pct_complete}%
                            </Badge>
                          </div>
                          <div className="mono mt-0.5 text-[11px] text-t3">
                            {g.linked_account_name
                              ? `Synced to ${g.linked_account_name}`
                              : "Manual progress"}
                            {g.target_date ? ` · Due ${g.target_date}` : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete ${g.name}`}
                          onClick={() => void handleDeleteGoal(g.id)}
                          className="cursor-pointer rounded p-1 text-t3 hover:text-crit"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-pill bg-ground">
                        <div
                          className="h-full rounded-pill bg-signal transition-[width] duration-300"
                          style={{ width: `${Math.min(100, Math.max(3, g.pct_complete))}%` }}
                        />
                      </div>
                      <div className="mono flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-chalk">
                          {formatCompactMoney(g.current_minor, currency)}{" "}
                          <span className="text-t3">
                            / {formatCompactMoney(g.target_minor, currency)}
                          </span>
                        </span>
                        {g.required_monthly_minor != null && g.remaining_minor > 0 && (
                          <span className="text-lime">
                            Needs {formatCompactMoney(g.required_monthly_minor, currency)}/mo
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Set Budget Sheet */}
      <Sheet
        open={budgetOpen}
        onOpenChange={setBudgetOpen}
        eyebrow="Monthly Guardrail"
        title="Set Category Budget"
        description="Alert triggers at 80% utilization and projects month-end pace"
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          <Field label="Expense Category">
            <Select
              ariaLabel="Expense Category"
              value={budgetCatId}
              onValueChange={setBudgetCatId}
              placeholder="Choose category..."
              options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
            />
          </Field>
          <Field label={`Monthly Spend Limit (${currency})`}>
            <TextInput
              type="number"
              min={100}
              step={100}
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
              placeholder="15000"
              required
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="ghost" onClick={() => setBudgetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingBudget || !budgetCatId}>
              {savingBudget ? "Saving..." : "Save Budget"}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* New Goal Sheet */}
      <Sheet
        open={goalOpen}
        onOpenChange={setGoalOpen}
        eyebrow="Wealth Milestone"
        title="Create Financial Goal"
        description="Track target corpus with optional live balance sync to an account"
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <Field label="Goal Name">
            <TextInput
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              placeholder="e.g., 12-Month Emergency Fund, House Down Payment"
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Target Amount (${currency})`}>
              <TextInput
                type="number"
                min={100}
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder="1000000"
                required
              />
            </Field>
            <Field label={`Current Saved (${currency})`}>
              <TextInput
                type="number"
                min={0}
                value={goalCurrent}
                onChange={(e) => setGoalCurrent(e.target.value)}
                placeholder="250000"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Planned Monthly (${currency})`}>
              <TextInput
                type="number"
                min={0}
                value={goalMonthly}
                onChange={(e) => setGoalMonthly(e.target.value)}
                placeholder="25000"
              />
            </Field>
            <Field label="Target Date (YYYY-MM-DD)">
              <TextInput
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
                placeholder="2028-12-31"
              />
            </Field>
          </div>
          <Field label="Link to Live Account Balance (Optional)">
            <Select
              ariaLabel="Linked Account"
              value={goalAccountId}
              onValueChange={setGoalAccountId}
              options={[
                { value: "none", label: "Manual progress (not linked)" },
                ...accounts.map((a) => ({ value: String(a.id), label: a.name })),
              ]}
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="ghost" onClick={() => setGoalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingGoal}>
              {savingGoal ? "Saving..." : "Create Goal"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
