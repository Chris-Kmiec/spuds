import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordPartyView, VISITOR_KEY, type ViewClient } from "./party-view";

/**
 * A stand-in for Supabase's lazy query builder: the request only goes out
 * when `.then()` is called, so that is what these tests watch for.
 */
function fakeClient() {
  const calls: { fn: string; args: Record<string, string> }[] = [];
  let thenCalled = 0;
  const builder: PromiseLike<unknown> = {
    then(onFulfilled) {
      thenCalled++;
      return Promise.resolve({ data: null, error: null }).then(onFulfilled);
    },
  };
  const client: ViewClient = {
    rpc(fn, args) {
      calls.push({ fn, args });
      return builder;
    },
  };
  return { client, calls, sent: () => thenCalled };
}

function fakeStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    store,
  };
}

const EVENT = "11111111-1111-4111-8111-111111111111";

describe("recordPartyView", () => {
  beforeEach(() => {
    vi.stubGlobal("navigator", { webdriver: false });
    vi.stubGlobal("localStorage", fakeStorage());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("actually sends the request (the builder is lazy until .then is called)", () => {
    const { client, calls, sent } = fakeClient();
    expect(recordPartyView(EVENT, client)).toBe(true);
    expect(sent()).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].fn).toBe("record_party_view");
    expect(calls[0].args.p_event_id).toBe(EVENT);
    expect(calls[0].args.p_visitor_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("keeps one visitor id per browser, so repeat visits count once", () => {
    vi.stubGlobal("localStorage", fakeStorage({ [VISITOR_KEY]: "returning-visitor" }));
    const { client, calls } = fakeClient();
    recordPartyView(EVENT, client);
    expect(calls[0].args.p_visitor_id).toBe("returning-visitor");
    expect(localStorage.getItem(VISITOR_KEY)).toBe("returning-visitor");
  });

  it("stores a fresh visitor id on the first visit", () => {
    const { client, calls } = fakeClient();
    recordPartyView(EVENT, client);
    expect(localStorage.getItem(VISITOR_KEY)).toBe(calls[0].args.p_visitor_id);
  });

  it("skips automated browsers", () => {
    vi.stubGlobal("navigator", { webdriver: true });
    const { client, sent } = fakeClient();
    expect(recordPartyView(EVENT, client)).toBe(false);
    expect(sent()).toBe(0);
  });

  it("skips when storage is blocked, rather than over-counting", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => undefined,
    });
    const { client, sent } = fakeClient();
    expect(recordPartyView(EVENT, client)).toBe(false);
    expect(sent()).toBe(0);
  });

  it("swallows a failed request: analytics never surface an error", async () => {
    const client: ViewClient = {
      rpc: () => ({
        then: (_ok, onRejected) => Promise.reject(new Error("offline")).then(undefined, onRejected),
      }),
    };
    expect(recordPartyView(EVENT, client)).toBe(true);
    await new Promise((r) => setTimeout(r, 0)); // an unhandled rejection would fail the run
  });
});
