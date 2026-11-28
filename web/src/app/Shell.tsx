import {
  ArrowLeftRight,
  FileUp,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  Settings,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { cx, RING } from "../components/kit";
import { isLight, toggleTheme } from "../lib/theme";
import { useSession } from "./session";

const NAV_ITEMS = [
  { path: "/", label: "Overview", icon: LayoutDashboard },
  { path: "/accounts", label: "Accounts & Wealth", icon: Wallet },
  { path: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { path: "/imports", label: "Imports & Review", icon: FileUp },
  { path: "/recurring", label: "Recurring", icon: Repeat },
  { path: "/settings", label: "Settings", icon: Settings },
] as const;

export default function Shell() {
  const { me, logout } = useSession();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [light, setLight] = useState(isLight);
  const location = useLocation();
  const suffix = location.search.includes("fixtures=1") ? "?fixtures=1" : "";

  if (!me) return null;

  const initials = (me.display_name || me.email)
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const renderLinks = (mini: boolean, onClick?: () => void) => (
    <nav aria-label="Primary navigation" className="space-y-1">
      {NAV_ITEMS.map(({ path, label, icon: IconComp }) => (
        <NavLink
          key={path}
          to={`${path}${suffix}`}
          end={path === "/"}
          onClick={onClick}
          className={({ isActive }) =>
            cx(
              "flex h-9 items-center gap-2.5 rounded-pill px-3 text-[13px] transition-colors",
              RING,
              mini && "justify-center px-0",
              isActive
                ? "bg-iris/15 font-medium text-t1 [&_svg]:text-iris"
                : "text-t2 hover:bg-raise hover:text-t1 [&_svg]:text-t3",
            )
          }
        >
          <IconComp className="size-4 shrink-0" />
          {!mini && <span className="truncate">{label}</span>}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-void text-t1">
      {/* Desktop sidebar */}
      <aside
        className={cx(
          "hidden shrink-0 flex-col border-r border-line bg-void px-3 py-4 transition-[width] duration-200 lg:flex",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        <div className={cx("mb-5 flex items-center gap-2.5 px-1", collapsed && "justify-center")}>
          <span className="brand-mark size-7 shrink-0 rounded-lg" aria-hidden />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="display truncate text-sm font-semibold text-t1">Kosh</div>
              <div className="truncate text-[11px] text-t3">Personal Wealth AI</div>
            </div>
          )}
          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((v) => !v)}
            className={cx("rounded-input p-1 text-t3 hover:bg-raise hover:text-t1", RING)}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>

        <div className="flex-1">{renderLinks(collapsed)}</div>

        <div className="mt-4 space-y-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => setLight(toggleTheme())}
            className={cx(
              "flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-pill px-3 text-xs text-t2 hover:bg-raise hover:text-t1",
              collapsed && "justify-center px-0",
              RING,
            )}
          >
            {light ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
            {!collapsed && <span>{light ? "Dark theme" : "Light theme"}</span>}
          </button>

          <div
            className={cx(
              "flex items-center gap-2.5 rounded-card border border-line bg-card p-2",
              collapsed && "justify-center p-1.5",
            )}
          >
            <span className="avatar grid size-7 shrink-0 place-items-center rounded-pill text-[11px] font-semibold text-on-iris">
              {initials}
            </span>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-t1">{me.display_name || "Owner"}</div>
                <div className="truncate text-[11px] text-t3">{me.email}</div>
              </div>
            )}
            {!collapsed && (
              <button
                type="button"
                aria-label="Sign out"
                onClick={() => void logout()}
                className={cx("rounded-input p-1 text-t3 hover:bg-raise hover:text-crit", RING)}
              >
                <LogOut className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-[var(--color-scrim)]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative flex h-full w-64 flex-col border-r border-line bg-card p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="brand-mark size-6 rounded-lg" />
                <span className="display text-sm font-semibold">Kosh</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileOpen(false)}
                className="rounded-input p-1 text-t3 hover:bg-raise hover:text-t1"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1">{renderLinks(false, () => setMobileOpen(false))}</div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
              <button
                type="button"
                onClick={() => setLight(toggleTheme())}
                className="inline-flex items-center gap-1.5 text-xs text-t2"
              >
                {light ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
                <span>{light ? "Dark" : "Light"}</span>
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1 text-xs text-crit"
              >
                <LogOut className="size-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-line px-4 lg:hidden">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
            className={cx("rounded-input p-1.5 text-t2 hover:bg-raise hover:text-t1", RING)}
          >
            <MenuIcon className="size-5" />
          </button>
          <div className="flex items-center gap-2">
            <span className="brand-mark size-5 rounded-md" />
            <span className="display text-sm font-semibold">Kosh</span>
          </div>
          <button
            type="button"
            aria-label="Toggle theme"
            onClick={() => setLight(toggleTheme())}
            className={cx("rounded-input p-1.5 text-t2 hover:bg-raise hover:text-t1", RING)}
          >
            {light ? <Moon className="size-4" /> : <Sun className="size-4" />}
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
