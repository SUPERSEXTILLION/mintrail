import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import {
  FIXTURE_ACCOUNTS,
  FIXTURE_CATEGORIES,
  FIXTURE_IMPORTS,
  FIXTURE_REVIEW_QUEUE,
} from "../dev/fixtures";
import ImportsPage from "./Imports";

vi.mock("../lib/api", () => ({
  api: vi.fn(async (path: string) => {
    if (path.startsWith("/api/v1/accounts")) return FIXTURE_ACCOUNTS;
    if (path.startsWith("/api/v1/categories")) return { items: FIXTURE_CATEGORIES };
    if (path.startsWith("/api/v1/imports")) return { items: FIXTURE_IMPORTS };
    if (path.startsWith("/api/v1/review-queue")) return FIXTURE_REVIEW_QUEUE;
    return { ok: true };
  }),
}));

vi.mock("../app/session", () => ({
  useSession: () => ({
    me: { id: 1, email: "demo@example.com", display_name: "Demo", default_currency: "INR" },
  }),
}));

it("renders upload form and merchant-grouped Needs Review queue", async () => {
  render(
    <MemoryRouter>
      <ImportsPage />
    </MemoryRouter>,
  );

  await waitFor(() => {
    expect(screen.getByText("Local Dairy Vendor")).toBeInTheDocument();
  });
  expect(screen.getByText("Family Monthly Support")).toBeInTheDocument();
  expect(screen.getByText("Needs Review (3)")).toBeInTheDocument();
});
