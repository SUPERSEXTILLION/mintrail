import { getDemoEngine } from "../dev/demoEngine";
import { FIXTURE_AUTH_CONFIG, isFixtureMode } from "../dev/fixtures";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function fixtureResponse(path: string, method: string, body?: unknown): unknown {
  const clean = path.split("?")[0];
  const engine = getDemoEngine();

  if (clean === "/api/v1/auth/config") return FIXTURE_AUTH_CONFIG;
  if (clean === "/api/v1/auth/me") {
    const signedOut = new URLSearchParams(window.location.search).get("signedout") === "1";
    if (signedOut) throw new ApiError(401, "Authentication required");
    return engine.user;
  }

  const handled = engine.handleRequest(path, method, body);
  if (handled !== null) return handled;

  if (clean === "/api/v1/advisor/ask" && method === "POST") {
    return {
      answer:
        "Your savings rate averaged 58%+ across the last 6 months, with Apartment Rent, Food & Dining, and Groceries as top spend categories while SIPs, RD, and Chits compounded consistently.",
      model: "gemini-4-hydrogen",
      estimated_cost_usd: 0.0021,
    };
  }
  if (method !== "GET") {
    return { ok: true, id: Date.now(), ...(typeof body === "object" && body ? body : {}) };
  }
  return {};
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; formData?: FormData } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  if (isFixtureMode()) {
    try {
      return fixtureResponse(path, method, options.body) as T;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(400, err instanceof Error ? err.message : "Demo request failed");
    }
  }

  const headers: Record<string, string> = {};
  let reqBody: BodyInit | undefined;
  if (options.formData) {
    reqBody = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    reqBody = JSON.stringify(options.body);
  }

  const resp = await fetch(path, {
    method,
    headers,
    body: reqBody,
    credentials: "include",
  });

  if (!resp.ok) {
    let msg = `Request failed (${resp.status})`;
    try {
      const data = await resp.json();
      if (data?.detail) msg = String(data.detail);
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(resp.status, msg);
  }

  if (resp.status === 204) return undefined as T;
  return (await resp.json()) as T;
}
