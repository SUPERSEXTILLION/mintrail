import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import * as SelectPrimitive from "@radix-ui/react-select";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { Calendar as CalendarIcon, Check, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export const RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-abyss";

/** Geometric Mintrail monogram mark styled purely via CSS custom properties (zero hex literals). */
export function MintrailLogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden
    >
      <defs>
        <linearGradient id="mlMarkMain" x1="6" y1="12" x2="58" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" style={{ stopColor: "var(--color-lime)" }} />
          <stop offset="60%" style={{ stopColor: "var(--color-signal)" }} />
          <stop offset="100%" style={{ stopColor: "var(--color-emerald)" }} />
        </linearGradient>
        <linearGradient id="mlMarkAccent" x1="26" y1="32" x2="46" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" style={{ stopColor: "var(--color-signal)" }} />
          <stop offset="100%" style={{ stopColor: "var(--color-emerald-deep)" }} />
        </linearGradient>
      </defs>
      <path
        d="M6 52V12H16.5L32 27.5L47.5 12H58V52H51V20L19 52V27.5L25.5 34L29 30.5L13 14.5V52H6Z"
        fill="url(#mlMarkMain)"
      />
      <polygon points="26,52 46,32 46,52" fill="url(#mlMarkAccent)" />
    </svg>
  );
}

export function Eyebrow({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("eyebrow", className)}>{children}</div>;
}

export type ButtonVariant =
  | "accent"
  | "primary"
  | "engraved"
  | "secondary"
  | "ghost"
  | "chalk"
  | "danger";

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "sm" | "md" | "lg" }) {
  const styles: Record<ButtonVariant, string> = {
    accent: "rounded-pill bg-lime text-on-lime border-transparent hover:brightness-95",
    primary: "rounded-button bg-signal text-on-signal border-transparent tracking-[0.03em] hover:brightness-95",
    engraved: "rounded-button bg-ground text-t1 border-t1/75 hover:border-t1 hover:bg-raise",
    secondary: "rounded-button bg-card text-t1 border-circuit hover:border-t1/60 hover:bg-raise",
    ghost: "rounded-button bg-transparent text-t2 border-line hover:border-circuit hover:text-t1",
    chalk: "rounded-pill bg-chalk text-on-chalk border-transparent tracking-[0.04em] hover:opacity-90",
    danger: "rounded-button bg-crit/10 text-crit border-crit/35 hover:bg-crit/20",
  };
  const sizes: Record<"sm" | "md" | "lg", string> = {
    sm: "h-8 px-3 text-xs",
    md: "h-10 px-4 text-[13px]",
    lg: "h-11 px-6 text-sm",
  };
  return (
    <button
      {...rest}
      className={cx(
        "t-ui inline-flex cursor-pointer items-center justify-center gap-2 border font-medium disabled:cursor-not-allowed disabled:opacity-45",
        sizes[size],
        styles[variant],
        RING,
        className,
      )}
    />
  );
}

export function Card({
  eyebrow,
  title,
  subtitle,
  action,
  signal = false,
  className,
  children,
}: {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  signal?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cx(
        "t-ui rounded-card border bg-card p-6",
        signal ? "border-signal" : "border-line",
        className,
      )}
    >
      {(eyebrow || title || action) && (
        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {eyebrow && <Eyebrow className="mb-1.5">{eyebrow}</Eyebrow>}
            {title && <h2 className="display text-[17px] font-medium text-t1">{title}</h2>}
            {subtitle && <p className="mt-1 text-xs text-ash">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

/** Modal-style code / terminal window card with traffic-light dots and hairline Circuit Border. */
export function TerminalCard({
  title,
  status,
  className,
  children,
}: {
  title: string;
  status?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cx("overflow-hidden rounded-[14px] border border-circuit bg-ground", className)}>
      <div className="flex items-center justify-between border-b border-divider bg-raise/70 px-4 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden>
          <span className="size-2 rounded-pill bg-crit/70" />
          <span className="size-2 rounded-pill bg-med/75" />
          <span className="size-2 rounded-pill bg-signal/80" />
        </div>
        <div className="flex items-center gap-2.5">
          {status}
          <span className="mono text-[11px] uppercase tracking-[0.06em] text-moss-70">{title}</span>
        </div>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-divider pb-6">
      <div className="min-w-0">
        {eyebrow && <Eyebrow className="mb-2">{eyebrow}</Eyebrow>}
        <h1 className="display text-[28px] leading-[1.1] font-normal tracking-[-0.02em] text-t1 sm:text-[32px]">
          {title}
        </h1>
        {subtitle && <div className="mt-2 text-[13px] text-t2">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export type Tone = "live" | "iris" | "mint" | "ember" | "violet" | "med" | "crit" | "info";

const BADGE_TONES: Record<Tone, string> = {
  live: "bg-lime text-on-lime border-transparent",
  iris: "bg-lime/12 text-lime border-circuit",
  mint: "bg-signal/12 text-signal border-signal/35",
  ember: "bg-ember/12 text-ember border-ember/35",
  violet: "bg-raise text-moss-80 border-circuit",
  med: "bg-med/12 text-med border-med/35",
  crit: "bg-crit/12 text-crit border-crit/35",
  info: "bg-line text-chalk border-line",
};

export function Badge({
  tone = "info",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-0.5 text-[11px] font-medium tracking-[0.03em] whitespace-nowrap",
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-card border border-line bg-card", className)} />;
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-circuit bg-ground/60 px-6 py-12 text-center">
      <p className="display text-base font-medium text-t1">{title}</p>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-t2">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="rounded-card border border-crit/40 bg-terminal-warm p-5 text-sm text-t1">
      <div className="eyebrow text-crit">System Error</div>
      <p className="mt-1.5 text-xs text-t1">{message}</p>
      {retry && (
        <Button size="sm" variant="engraved" className="mt-4" onClick={retry}>
          Retry request
        </Button>
      )}
    </div>
  );
}

export function TextInput({
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...rest}
      className={cx(
        "t-ui h-10 w-full rounded-input border border-line bg-abyss px-3.5 text-[13px] text-chalk placeholder:text-t3 hover:border-circuit focus:border-signal",
        RING,
        className,
      )}
    />
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-[11px] font-medium uppercase tracking-[0.05em] text-moss-70">
        {label}
      </span>
      {children}
      {hint && <span className="block text-[11px] text-t3">{hint}</span>}
    </label>
  );
}

export type SelectOption = { value: string; label: string };

export function Select({
  value,
  onValueChange,
  options,
  placeholder = "Select...",
  ariaLabel,
  className,
}: {
  value: string;
  onValueChange: (v: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={cx(
          "t-ui inline-flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-input border border-line bg-abyss px-3.5 text-[13px] text-t1 hover:border-circuit",
          RING,
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown className="size-3.5 text-moss-70" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-64 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-card border border-circuit bg-ground p-1 shadow-[var(--shadow-pop)]"
        >
          <SelectPrimitive.Viewport>
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                className="t-ui relative flex cursor-pointer items-center rounded-input py-2 pr-3 pl-7 text-[13px] text-t1 outline-none select-none data-[highlighted]:bg-raise"
              >
                <SelectPrimitive.ItemIndicator className="absolute left-2 inline-flex items-center">
                  <Check className="size-3.5 text-signal" />
                </SelectPrimitive.ItemIndicator>
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  ariaLabel,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  ariaLabel: string;
}) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={ariaLabel}
      className={cx(
        "t-ui relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-pill border",
        checked ? "border-signal bg-signal" : "border-circuit bg-ground",
        RING,
      )}
    >
      <SwitchPrimitive.Thumb
        className={cx(
          "block size-3.5 rounded-pill transition-transform duration-200",
          checked ? "translate-x-5 bg-on-signal" : "translate-x-0.5 bg-t1",
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export function Checkbox({
  checked,
  onCheckedChange,
  label,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-t2 select-none">
      <CheckboxPrimitive.Root
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        className={cx(
          "t-ui grid size-4 place-items-center rounded-[4px] border",
          checked ? "border-signal bg-signal text-on-signal" : "border-circuit bg-abyss",
          RING,
        )}
      >
        <CheckboxPrimitive.Indicator>
          <Check className="size-3 stroke-[2.5]" />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <span>{label}</span>
    </label>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly (readonly [T, string])[];
  value: T | "";
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      className="inline-flex flex-wrap items-center gap-0.5 rounded-pill border border-line bg-card p-1"
    >
      {options.map(([optVal, optLabel]) => (
        <ToggleGroup.Item
          key={optVal}
          value={optVal}
          className={cx(
            "t-ui cursor-pointer rounded-pill px-3 py-1 text-xs font-medium tracking-[0.04em]",
            value === optVal ? "bg-signal text-on-signal" : "text-ash hover:text-t1",
            RING,
          )}
        >
          {optLabel}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

export const Tabs = TabsPrimitive;
export const Popover = PopoverPrimitive;

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  eyebrow,
  wide = false,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  eyebrow?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[var(--color-scrim)] backdrop-blur-[4px]" />
        <DialogPrimitive.Content
          className={cx(
            "fixed top-0 right-0 z-50 flex h-full w-full flex-col border-l border-circuit bg-ground p-6 outline-none",
            wide ? "max-w-xl" : "max-w-md",
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b border-divider pb-4">
            <div>
              {eyebrow && <Eyebrow className="mb-1">{eyebrow}</Eyebrow>}
              <DialogPrimitive.Title className="display text-lg font-medium text-t1">
                {title}
              </DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="mt-1 text-xs text-t2">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label="Close panel"
              className={cx("t-ui rounded-input border border-line p-1.5 text-t2 hover:border-circuit hover:text-t1", RING)}
            >
              <X className="size-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="mt-5 flex-1 overflow-y-auto pr-1">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  eyebrow,
  headerAction,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  eyebrow?: string;
  headerAction?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[var(--color-scrim)] backdrop-blur-[6px]" />
        <DialogPrimitive.Content
          className={cx(
            "fixed top-1/2 left-1/2 z-50 flex h-[86vh] w-[calc(100vw-24px)] max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[16px] border border-circuit bg-ground shadow-[var(--shadow-pop)] outline-none sm:h-[82vh] sm:w-[calc(100vw-48px)]",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-divider bg-raise/70 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              {eyebrow && <Eyebrow className="mb-1">{eyebrow}</Eyebrow>}
              <DialogPrimitive.Title className="display truncate text-lg font-medium text-t1 sm:text-xl">
                {title}
              </DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="mt-0.5 text-xs text-t2">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {headerAction}
              <DialogPrimitive.Close
                aria-label="Close window"
                className={cx(
                  "t-ui rounded-input border border-line bg-ground p-1.5 text-t2 hover:border-circuit hover:text-t1",
                  RING,
                )}
              >
                <X className="size-4" />
              </DialogPrimitive.Close>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function monthDays(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month, 1));
  const startDow = first.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(startDow).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return cells;
}

const MONTH_OPTIONS: SelectOption[] = [
  { value: "0", label: "Jan" },
  { value: "1", label: "Feb" },
  { value: "2", label: "Mar" },
  { value: "3", label: "Apr" },
  { value: "4", label: "May" },
  { value: "5", label: "Jun" },
  { value: "6", label: "Jul" },
  { value: "7", label: "Aug" },
  { value: "8", label: "Sep" },
  { value: "9", label: "Oct" },
  { value: "10", label: "Nov" },
  { value: "11", label: "Dec" },
];

/** Designed Radix Popover date-range calendar with direct month/year selectors (no native date input). */
export function DateRangePopover({
  from,
  to,
  active,
  onSelect,
}: {
  from: string;
  to: string;
  active: boolean;
  onSelect: (range: { from: string; to: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const nowYear = new Date().getUTCFullYear();
  const initialDate = from ? new Date(`${from}T00:00:00Z`) : new Date();
  const [viewYear, setViewYear] = useState(initialDate.getUTCFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getUTCMonth());
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);

  useEffect(() => {
    setDraftFrom(from);
    setDraftTo(to);
    if (from) {
      const dt = new Date(`${from}T00:00:00Z`);
      if (!Number.isNaN(dt.getTime())) {
        setViewYear(dt.getUTCFullYear());
        setViewMonth(dt.getUTCMonth());
      }
    }
  }, [from, to]);

  const yearOptions: SelectOption[] = [];
  for (let y = nowYear + 1; y >= 2018; y--) {
    yearOptions.push({ value: String(y), label: String(y) });
  }

  const cells = monthDays(viewYear, viewMonth);

  const stepMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  };

  const applyQuick = (startIso: string, endIso: string) => {
    setDraftFrom(startIso);
    setDraftTo(endIso);
    const dt = new Date(`${startIso}T00:00:00Z`);
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth());
    onSelect({ from: startIso, to: endIso });
    setOpen(false);
  };

  const pickDay = (iso: string) => {
    if (!draftFrom || (draftFrom && draftTo)) {
      setDraftFrom(iso);
      setDraftTo("");
    } else if (iso < draftFrom) {
      setDraftTo(draftFrom);
      setDraftFrom(iso);
    } else {
      setDraftTo(iso);
    }
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          className={cx(
            "t-ui inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-pill border px-3 text-xs font-medium tracking-[0.03em]",
            active
              ? "border-signal bg-signal/15 text-t1"
              : "border-line bg-card text-ash hover:border-circuit hover:text-t1",
            RING,
          )}
        >
          <CalendarIcon className="size-3.5 text-signal" />
          <span>{active && from && to ? `${from} to ${to}` : "Custom"}</span>
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={6}
          className="z-50 w-80 rounded-card border border-circuit bg-ground p-4 shadow-[var(--shadow-pop)]"
        >
          {/* Quick financial-year / calendar-year jumps */}
          <div className="mb-3 flex flex-wrap gap-1.5 border-b border-divider pb-3">
            {[
              { label: `FY ${String(nowYear - 1).slice(-2)}-${String(nowYear).slice(-2)}`, from: `${nowYear - 1}-04-01`, to: `${nowYear}-03-31` },
              { label: `FY ${String(nowYear - 2).slice(-2)}-${String(nowYear - 1).slice(-2)}`, from: `${nowYear - 2}-04-01`, to: `${nowYear - 1}-03-31` },
              { label: String(nowYear - 1), from: `${nowYear - 1}-01-01`, to: `${nowYear - 1}-12-31` },
              { label: String(nowYear), from: `${nowYear}-01-01`, to: `${nowYear}-12-31` },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => applyQuick(q.from, q.to)}
                className="t-ui mono cursor-pointer rounded-pill border border-line bg-card px-2.5 py-0.5 text-[10px] text-t2 hover:border-signal hover:text-t1"
              >
                {q.label}
              </button>
            ))}
          </div>

          {/* Direct Month & Year jump selectors + prev/next steppers */}
          <div className="mb-3 flex items-center justify-between gap-1.5">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => stepMonth(-1)}
              className="t-ui shrink-0 rounded-input border border-line p-1.5 text-t2 hover:border-circuit hover:bg-raise hover:text-t1"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <div className="grid flex-1 grid-cols-2 gap-1.5">
              <Select
                ariaLabel="Jump to month"
                value={String(viewMonth)}
                onValueChange={(v) => setViewMonth(Number(v))}
                options={MONTH_OPTIONS}
                className="h-8 px-2.5 text-xs"
              />
              <Select
                ariaLabel="Jump to year"
                value={String(viewYear)}
                onValueChange={(v) => setViewYear(Number(v))}
                options={yearOptions}
                className="h-8 px-2.5 text-xs"
              />
            </div>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => stepMonth(1)}
              className="t-ui shrink-0 rounded-input border border-line p-1.5 text-t2 hover:border-circuit hover:bg-raise hover:text-t1"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] uppercase tracking-[0.05em] text-t3">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((iso, i) => {
              if (!iso) return <div key={`e-${i}`} />;
              const isEdge = iso === draftFrom || iso === draftTo;
              const inBetween = Boolean(draftFrom && draftTo && iso > draftFrom && iso < draftTo);
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => pickDay(iso)}
                  className={cx(
                    "t-ui mono h-7 cursor-pointer rounded-input text-xs",
                    isEdge
                      ? "bg-signal font-medium text-on-signal"
                      : inBetween
                        ? "bg-signal/18 text-t1"
                        : "text-t2 hover:bg-raise hover:text-t1",
                  )}
                >
                  {Number(iso.slice(-2))}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-divider pt-3">
            <span className="mono text-[11px] text-t3">
              {draftFrom || "Start"} .. {draftTo || "End"}
            </span>
            <Button
              size="sm"
              variant="primary"
              disabled={!draftFrom || !draftTo}
              onClick={() => {
                if (draftFrom && draftTo) {
                  onSelect({ from: draftFrom, to: draftTo });
                  setOpen(false);
                }
              }}
            >
              Apply
            </Button>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
