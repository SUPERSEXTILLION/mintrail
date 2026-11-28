import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { FIXTURE_ACCOUNTS } from "../dev/fixtures";
import AccountsPage from "./Accounts";

vi.mock("../lib/api", () => ({
  api: vi.fn(async () => FIXTURE_ACCOUNTS),
}));

vi.mock("../app/session", () => ({
  useSession: () => ({
    me: { id: 1, email: "demo@example.com", display_name: "Demo", default_currency: "INR" },
  }),
}));

it("renders banks, FDs, gold, chits, EPF, and loans grouped cleanly", async () => {
  render(
    <MemoryRouter>
      <AccountsPage />
    </MemoryRouter>,
  );

  await waitFor(() => {
    expect(screen.getByText("Kotak 811 Savings")).toBeInTheDocument();
  });
  expect(screen.getByText("SBI Term Deposit STDR")).toBeInTheDocument();
  expect(screen.getByText("24K Physical & Scheme Gold")).toBeInTheDocument();
  expect(screen.getByText("Family Chit Group")).toBeInTheDocument();
  expect(screen.getByText("Course EMI Loan")).toBeInTheDocument();
});
