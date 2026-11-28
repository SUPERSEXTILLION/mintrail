import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import SettingsPage from "./Settings";
import TransactionsPage from "./Transactions";

describe("Sprint A & B UI (Quick-Add, Split Transactions, FX Rates, Rule Builder)", () => {
  it("renders Transactions with Add Transaction, Split sheet, and Delete controls", async () => {
    window.history.pushState({}, "", "/transactions?fixtures=1");
    render(
      <MemoryRouter initialEntries={["/transactions?fixtures=1"]}>
        <TransactionsPage />
      </MemoryRouter>,
    );

    const addBtn = await screen.findByRole("button", { name: /Add Transaction/i });
    expect(addBtn).toBeInTheDocument();

    // Open Split sheet for the first transaction
    const splitBtns = await screen.findAllByRole("button", { name: /^Split /i });
    expect(splitBtns.length).toBeGreaterThan(0);
    fireEvent.click(splitBtns[0]);

    expect(await screen.findByText("Remaining to allocate")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Apply Split/i })).toBeInTheDocument();
  });

  it("renders Settings with Restore Backup, FX Rates, Rule Builder, and Chat telemetry", async () => {
    window.history.pushState({}, "", "/settings?fixtures=1");
    render(
      <MemoryRouter initialEntries={["/settings?fixtures=1"]}>
        <SettingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("button", { name: /Restore JSON Backup/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Refresh Live FX/i })).toBeInTheDocument();
    expect(screen.getByText(/FX Conversion Rates/i)).toBeInTheDocument();
    expect(screen.getByText("Merchant Rule Builder & Saved Rules")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Preview Matches/i })).toBeInTheDocument();
    expect(screen.getByText(/12 chats/i)).toBeInTheDocument();
  });
});
