import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { FIXTURE_OVERVIEW } from "../dev/fixtures";
import OverviewPage from "./Overview";

vi.mock("../lib/api", () => ({
  api: vi.fn(async () => FIXTURE_OVERVIEW),
}));

vi.mock("../app/session", () => ({
  useSession: () => ({
    me: { id: 1, email: "demo@example.com", display_name: "Demo", default_currency: "INR" },
  }),
}));

it("renders Overview KPIs, range presets, and top merchants", async () => {
  render(
    <MemoryRouter initialEntries={["/?range=1M"]}>
      <OverviewPage />
    </MemoryRouter>,
  );

  await waitFor(() => {
    expect(screen.getByText("Net Worth")).toBeInTheDocument();
  });
  expect(screen.getByText("True Spend")).toBeInTheDocument();
  expect(screen.getByText("7d")).toBeInTheDocument();
  expect(screen.getByText("FY")).toBeInTheDocument();
  expect(screen.getByText("Swiggy Food & Dineout")).toBeInTheDocument();
});
