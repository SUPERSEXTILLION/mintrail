import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import {
  FIXTURE_ACCOUNTS,
  FIXTURE_CATEGORIES,
  FIXTURE_IMPORTS,
  FIXTURE_REVIEW_QUEUE,
} from "../dev/fixtures";
import { api } from "../lib/api";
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

it("renders upload form and applies pre-suggested HIL review categories on click", async () => {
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

  // Clicking Apply on Local Dairy Vendor (which already has suggested_category_id=2) must resolve immediately
  fireEvent.click(screen.getByRole("button", { name: "Apply (18)" }));

  await waitFor(() => {
    expect(screen.queryByText("Local Dairy Vendor")).not.toBeInTheDocument();
  });
  expect(api).toHaveBeenCalledWith(
    "/api/v1/review-queue/resolve",
    expect.objectContaining({
      method: "POST",
      body: {
        merchant_clean: "Local Dairy Vendor",
        category_id: 2,
        save_rule: true,
      },
    }),
  );
});
