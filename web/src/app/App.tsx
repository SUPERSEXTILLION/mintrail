import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router";
import { isDemoBuild } from "../dev/fixtures";
import AccountsPage from "../pages/Accounts";
import DevKitPage from "../pages/DevKit";
import ImportsPage from "../pages/Imports";
import LandingSignIn from "../pages/LandingSignIn";
import OverviewPage from "../pages/Overview";
import RecurringPage from "../pages/Recurring";
import SettingsPage from "../pages/Settings";
import TransactionsPage from "../pages/Transactions";
import { SessionProvider, useSession } from "./session";
import Shell from "./Shell";

const ReportsPage = lazy(() => import("../pages/Reports"));
const PlanPage = lazy(() => import("../pages/Plan"));

function Gate() {
  const { me, loading } = useSession();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-void text-xs text-t3">
        Loading workspace...
      </div>
    );
  }
  if (!me) return <LandingSignIn />;
  return <Shell />;
}

function AppRouter({ children }: { children: ReactNode }) {
  return isDemoBuild() ? <HashRouter>{children}</HashRouter> : <BrowserRouter>{children}</BrowserRouter>;
}

export default function App() {
  return (
    <AppRouter>
      <SessionProvider>
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-void text-xs text-t3">
              Loading module...
            </div>
          }
        >
          <Routes>
            <Route path="/dev/kit" element={<DevKitPage />} />
            <Route element={<Gate />}>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/accounts" element={<AccountsPage />} />
              <Route path="/transactions" element={<TransactionsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/plan" element={<PlanPage />} />
              <Route path="/imports" element={<ImportsPage />} />
              <Route path="/recurring" element={<RecurringPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </SessionProvider>
    </AppRouter>
  );
}
