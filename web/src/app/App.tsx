import { BrowserRouter, Navigate, Route, Routes } from "react-router";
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

export default function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <Routes>
          <Route path="/dev/kit" element={<DevKitPage />} />
          <Route element={<Gate />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/imports" element={<ImportsPage />} />
            <Route path="/recurring" element={<RecurringPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  );
}
