import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import PlanPage from "./Plan";
import RecurringPage from "./Recurring";
import ReportsPage from "./Reports";

describe("Reports, Plan & Bills Calendar pages (fixture mode)", () => {
  it("renders Reports with Cashflow Sankey, Net Worth, and Money In/Out", async () => {
    window.history.pushState({}, "", "/reports?fixtures=1");
    render(
      <MemoryRouter initialEntries={["/reports?fixtures=1"]}>
        <ReportsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Cashflow Sankey")).toBeInTheDocument();
    expect(screen.getByText("Net Worth History")).toBeInTheDocument();
    expect(screen.getByText("Money In vs Money Out")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Cashflow Sankey diagram" })).toBeInTheDocument();
  });

  it("renders Plan with FIRE simulator, budgets, and financial goals", async () => {
    window.history.pushState({}, "", "/plan?fixtures=1");
    render(
      <MemoryRouter initialEntries={["/plan?fixtures=1"]}>
        <PlanPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Wealth & Financial Independence Simulator")).toBeInTheDocument();
    expect(screen.getByText("Monthly Category Budgets")).toBeInTheDocument();
    expect(screen.getByText("12-Month Emergency Fund")).toBeInTheDocument();
  });

  it("renders Recurring Bills Calendar view", async () => {
    window.history.pushState({}, "", "/recurring?fixtures=1");
    render(
      <MemoryRouter initialEntries={["/recurring?fixtures=1"]}>
        <RecurringPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Recurring & Bills Calendar")).toBeInTheDocument();
    expect(screen.getByText("Day Inspector")).toBeInTheDocument();
  });
});
