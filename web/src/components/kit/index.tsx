import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import * as SelectPrimitive from "@radix-ui/react-select";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { Calendar as CalendarIcon, Check, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export const RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-iris focus-visible:ring-offset-2 focus-visible:ring-offset-void";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "sm" | "md" }) {
  const styles: Record<ButtonVariant, string> = {
    primary: "bg-iris text-on-iris border-transparent hover:brightness-110",
    secondary: "bg-card text-t1 border-line hover:bg-raise hover:border-input",
    ghost: "bg-transparent text-t2 border-transparent hover:bg-raise hover:text-t1",
    danger: "bg-crit/15 text-crit border-crit/30 hover:bg-crit/25",
  };
  return (
    <button
      {...rest}
      className={cx(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-input border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-2.5 text-xs" : "h-9 px-3.5 text-[13px]",
        styles[variant],
        RING,
        className,
      )}
    />
  );
}

export function Card({
  title,
  subtitle,
  action,
  className,
  children,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cx("rounded-card border border-line bg-card p-5", className)}>
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="display text-[15px] font-medium text-t1">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-t3">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="display text-2xl font-medium tracking-[-0.03em] text-t1">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-t3">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export type Tone = "iris" | "mint" | "ember" | "violet" | "med" | "crit" | "info";

const BADGE_TONES: Record<Tone, string> = {
  iris: "bg-iris/15 text-iris border-iris/30",
  mint: "bg-mint/15 text-mint border-mint/30",
  ember: "bg-ember/15 text-ember border-ember/30",
  violet: "bg-violet/15 text-violet border-violet/30",
  med: "bg-med/15 text-med border-med/30",
  crit: "bg-crit/15 text-crit border-crit/30",
  info: "bg-raise text-t2 border-line",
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
        "inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-card bg-raise", className)} />;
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
    <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-line bg-card/50 px-6 py-10 text-center">
      <p className="display text-sm font-medium text-t1">{title}</p>
      <p className="mt-1 max-w-md text-xs text-t3">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="rounded-card border border-crit/40 bg-crit/10 p-5 text-sm text-t1">
      <p className="font-medium text-crit">Something went wrong</p>
      <p className="mt-1 text-xs text-t2">{message}</p>
      {retry && (
        <Button size="sm" className="mt-3" onClick={retry}>
          Try again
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
        "h-9 w-full rounded-input border border-line bg-void px-3 text-[13px] text-t1 placeholder:text-t3 transition-colors hover:border-input focus:border-iris",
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
      <span className="block text-xs font-medium text-t2">{label}</span>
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
          "inline-flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-input border border-line bg-void px-3 text-[13px] text-t1 transition-colors hover:border-input",
          RING,
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown className="size-3.5 text-t3" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-64 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-card border border-line bg-card p-1 shadow-[var(--shadow-pop)]"
        >
          <SelectPrimitive.Viewport>
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                className="relative flex cursor-pointer items-center rounded-input py-1.5 pr-3 pl-7 text-[13px] text-t1 outline-none select-none data-[highlighted]:bg-raise"
              >
                <SelectPrimitive.ItemIndicator className="absolute left-2 inline-flex items-center">
                  <Check className="size-3.5 text-iris" />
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
        "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-pill border transition-colors",
        checked ? "border-iris bg-iris" : "border-control bg-raise",
        RING,
      )}
    >
      <SwitchPrimitive.Thumb
        className={cx(
          "block size-3.5 rounded-pill bg-t1 transition-transform",
          checked ? "translate-x-4" : "translate-x-0.5",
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
          "grid size-4 place-items-center rounded-[4px] border transition-colors",
          checked ? "border-iris bg-iris text-on-iris" : "border-control bg-void",
          RING,
        )}
      >
        <CheckboxPrimitive.Indicator>
          <Check className="size-3" />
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
      className="inline-flex flex-wrap items-center gap-0.5 rounded-pill border border-line bg-card p-0.5"
    >
      {options.map(([optVal, optLabel]) => (
        <ToggleGroup.Item
          key={optVal}
          value={optVal}
          className={cx(
            "cursor-pointer rounded-pill px-2.5 py-1 text-xs font-medium transition-colors",
            value === optVal ? "bg-iris text-on-iris" : "text-t2 hover:text-t1",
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

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[var(--color-scrim)] backdrop-blur-[2px]" />
        <DialogPrimitive.Content className="fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col border-l border-line bg-card p-6 shadow-[var(--shadow-pop)] outline-none">
          <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
            <div>
              <DialogPrimitive.Title className="display text-lg font-medium text-t1">
                {title}
              </DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="mt-0.5 text-xs text-t3">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label="Close panel"
              className={cx("rounded-input p-1.5 text-t3 hover:bg-raise hover:text-t1", RING)}
            >
              <X className="size-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="mt-4 flex-1 overflow-y-auto pr-1">{children}</div>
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

/** Designed Radix Popover date-range calendar (no native date input). */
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
  const initialDate = from ? new Date(`${from}T00:00:00Z`) : new Date();
  const [viewYear, setViewYear] = useState(initialDate.getUTCFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getUTCMonth());
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);

  const cells = monthDays(viewYear, viewMonth);
  const monthLabel = new Date(Date.UTC(viewYear, viewMonth, 1)).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const stepMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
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
            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-pill border px-3 text-xs font-medium transition-colors",
            active
              ? "border-iris bg-iris/15 text-t1"
              : "border-line bg-card text-t2 hover:border-input hover:text-t1",
            RING,
          )}
        >
          <CalendarIcon className="size-3.5 text-iris" />
          <span>{active && from && to ? `${from} to ${to}` : "Custom"}</span>
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={6}
          className="z-50 w-72 rounded-card border border-line bg-card p-3.5 shadow-[var(--shadow-pop)]"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => stepMonth(-1)}
              className="rounded-input p-1 text-t2 hover:bg-raise hover:text-t1"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="display text-xs font-medium text-t1">{monthLabel}</span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => stepMonth(1)}
              className="rounded-input p-1 text-t2 hover:bg-raise hover:text-t1"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] text-t3">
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
                    "h-7 cursor-pointer rounded-input text-xs tabular-nums transition-colors",
                    isEdge
                      ? "bg-iris font-medium text-on-iris"
                      : inBetween
                        ? "bg-iris/20 text-t1"
                        : "text-t2 hover:bg-raise hover:text-t1",
                  )}
                >
                  {Number(iso.slice(-2))}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
            <span className="text-[11px] text-t3 tabular-nums">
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
