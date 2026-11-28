import {
  ArrowLeftRight,
  BarChart3,
  FileUp,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Repeat,
  Settings,
  Sun,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { cx, MintrailLogoMark, Popover, RING } from "../components/kit";
import { isDemoBuild } from "../dev/fixtures";
import { isLight, toggleTheme } from "../lib/theme";
import { useSession } from "./session";

const NAV_ITEMS = [
  { path: "/", label: "Overview", icon: LayoutDashboard },
  { path: "/accounts", label: "Accounts", icon: Wallet },
  { path: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { path: "/reports", label: "Reports", icon: BarChart3 },
  { path: "/plan", label: "Plan", icon: Target },
  { path: "/recurring", label: "Bills", icon: Repeat },
  { path: "/imports", label: "Imports", icon: FileUp },
  { path: "/settings", label: "Settings", icon: Settings },
] as const;

export default function Shell() {
  const { me, logout } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [light, setLight] = useState(isLight);
  const location = useLocation();
  const suffix = location.search.includes("fixtures=1") ? "?fixtures=1" : "";

  if (!me) return null;

  const shortName = (me.display_name || me.email.split("@")[0]).split(/\s+/)[0];
  const demoMode = isDemoBuild();

  return (
    <div className="flex min-h-screen flex-col bg-abyss text-t2">
      {demoMode && (
        <div className="border-b border-signal/30 bg-ground px-4 py-1.5 text-center text-[11px] text-t2">
          <span className="mono text-signal">LIVE INTERACTIVE DEMO</span>
          <span className="mx-2 text-t3">·</span>
          <span>Synthetic multi-currency vault (all edits stay locally in your browser)</span>
          <span className="mx-2 text-t3">·</span>
          <a
            href="https://github.com/SUPERSEXTILLION/mintrail"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-chalk underline decoration-signal underline-offset-2 hover:text-signal"
          >
            Self-Host on GitHub
          </a>
        </div>
      )}
      {/* Modal Carbon Veil + Sandclock 3px Signal Mint active-underline top navigation bar */}
      <header className="sticky top-0 z-30 h-16 w-full border-b border-divider bg-raise/90 shadow-[var(--shadow-nav)] backdrop-blur-[10px]">
        <div className="mx-auto flex h-full w-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Left: Mintrail monogram mark + wordmark */}
          <Link
            to={`/${suffix}`}
            className={cx("flex shrink-0 items-center gap-2.5 rounded-input py-1", RING)}
          >
            <MintrailLogoMark className="size-7 shrink-0" />
            <div className="flex items-baseline gap-2">
              <span className="display text-xl font-medium tracking-[-0.02em] text-t1">Mintrail</span>
            </div>
          </Link>

          {/* Center: Top-level nav links with Sandclock 3px Signal Mint active bottom border */}
          <nav
            aria-label="Primary navigation"
            className="hidden h-full items-stretch gap-5 lg:flex"
          >
            {NAV_ITEMS.map(({ path, label }) => (
              <NavLink
                key={path}
                to={`${path}${suffix}`}
                end={path === "/"}
                className={({ isActive }) =>
                  cx(
                    "t-ui relative inline-flex h-full items-center border-b-[3px] px-0.5 text-sm tracking-[0.03em]",
                    RING,
                    isActive
                      ? "border-signal font-medium text-chalk"
                      : "border-transparent font-normal text-ash hover:text-t1",
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Right: Theme toggle + Sandclock inverted Chalk utility pill */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label={light ? "Switch to dark terminal theme" : "Switch to mint frost light theme"}
              onClick={() => setLight(toggleTheme())}
              className={cx(
                "t-ui grid size-9 cursor-pointer place-items-center rounded-button border border-circuit/70 bg-ground/80 text-t2 hover:border-t1/60 hover:text-t1",
                RING,
              )}
            >
              {light ? <Moon className="size-4" /> : <Sun className="size-4" />}
            </button>

            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className={cx(
                    "t-ui hidden h-9 cursor-pointer items-center gap-2 rounded-pill bg-chalk px-4 text-xs font-medium tracking-[0.04em] text-on-chalk hover:opacity-90 sm:inline-flex",
                    RING,
                  )}
                >
                  <span className="size-2 rounded-pill bg-signal" aria-hidden />
                  <span className="max-w-[120px] truncate">{shortName}</span>
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  align="end"
                  sideOffset={8}
                  className="z-50 w-64 rounded-card border border-circuit bg-ground p-3.5 shadow-[var(--shadow-pop)]"
                >
                  <div className="border-b border-divider pb-3">
                    <div className="eyebrow">Active Vault</div>
                    <div className="mt-1 truncate text-sm font-medium text-t1">
                      {me.display_name || "Owner"}
                    </div>
                    <div className="mono truncate text-[11px] text-t3">{me.email}</div>
                  </div>
                  <div className="mt-2.5 space-y-1">
                    <Link
                      to={`/settings${suffix}`}
                      className="t-ui flex w-full items-center gap-2 rounded-input px-2.5 py-2 text-xs text-t2 hover:bg-raise hover:text-t1"
                    >
                      <Settings className="size-3.5 text-moss-70" />
                      <span>Vault Settings & AI Costs</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="t-ui flex w-full cursor-pointer items-center gap-2 rounded-input px-2.5 py-2 text-xs text-crit hover:bg-crit/10"
                    >
                      <LogOut className="size-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              className={cx(
                "t-ui grid size-9 cursor-pointer place-items-center rounded-button border border-circuit/70 bg-ground/80 text-t1 hover:border-t1 lg:hidden",
                RING,
              )}
            >
              <MenuIcon className="size-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile navigation drawer (390px friendly) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-[var(--color-scrim)] backdrop-blur-[3px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative ml-auto flex h-full w-72 max-w-[85vw] flex-col border-l border-circuit bg-ground p-5">
            <div className="mb-6 flex items-center justify-between border-b border-divider pb-4">
              <div className="flex items-center gap-2.5">
                <MintrailLogoMark className="size-6" />
                <span className="display text-lg font-medium text-t1">Mintrail</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileOpen(false)}
                className="rounded-input border border-line p-1.5 text-t2 hover:border-circuit hover:text-t1"
              >
                <X className="size-4" />
              </button>
            </div>

            <nav aria-label="Mobile navigation" className="flex-1 space-y-1">
              {NAV_ITEMS.map(({ path, label, icon: IconComp }) => (
                <NavLink
                  key={path}
                  to={`${path}${suffix}`}
                  end={path === "/"}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cx(
                      "t-ui flex items-center gap-3 rounded-input border-l-[3px] px-3 py-2.5 text-sm tracking-[0.02em]",
                      isActive
                        ? "border-signal bg-raise font-medium text-chalk"
                        : "border-transparent text-ash hover:bg-card hover:text-t1",
                    )
                  }
                >
                  <IconComp className="size-4 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>

            <div className="mt-4 border-t border-divider pt-4">
              <div className="mb-3">
                <div className="truncate text-xs font-medium text-t1">{me.display_name || "Owner"}</div>
                <div className="mono truncate text-[11px] text-t3">{me.email}</div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setLight(toggleTheme())}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-circuit px-3 py-1.5 text-xs text-t2 hover:text-t1"
                >
                  {light ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
                  <span>{light ? "Dark" : "Light"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-crit/40 px-3 py-1.5 text-xs text-crit hover:bg-crit/10"
                >
                  <LogOut className="size-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main terminal viewport */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>

      <footer className="mt-12 border-t border-divider bg-void/60 py-5">
        <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-3 px-4 text-[11px] tracking-[0.04em] text-deep-fern sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <MintrailLogoMark className="size-4" />
            <span className="display text-xs font-medium text-t2">Mintrail</span>
          </div>
          <span className="mono text-[11px] text-deep-fern">© {new Date().getFullYear()} Mintrail</span>
        </div>
      </footer>
    </div>
  );
}
