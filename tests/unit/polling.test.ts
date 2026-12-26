import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startPolling, type PollResult } from "@/lib/polling";
import { mergeMessages } from "@/lib/support-thread";

class FakeDocument extends EventTarget {
  visibilityState = "visible";
  show(visible: boolean) {
    this.visibilityState = visible ? "visible" : "hidden";
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

let page: FakeDocument;
let answer: PollResult;
let poll: ReturnType<typeof vi.fn<() => Promise<PollResult>>>;

beforeEach(() => {
  vi.useFakeTimers();
  page = new FakeDocument();
  vi.stubGlobal("document", page);
  answer = "quiet";
  poll = vi.fn(async () => answer);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("startPolling", () => {
  it("slows down while nothing arrives and speeds up when something does", async () => {
    startPolling(poll, { min: 4000, max: 30_000 }).wake();
    await wait(4000);
    expect(poll).toHaveBeenCalledTimes(1);
    await wait(120_000);
    const before = poll.mock.calls.length;
    await wait(60_000);
    expect(poll.mock.calls.length - before).toBe(2);

    answer = "news";
    await wait(30_000);
    const fast = poll.mock.calls.length;
    await wait(12_000);
    expect(poll.mock.calls.length - fast).toBe(3);
  });

  it("goes back to the fast pace when woken", async () => {
    const poller = startPolling(poll, { min: 4000, max: 30_000 });
    poller.wake();
    await wait(120_000);
    poll.mockClear();
    poller.wake();
    await wait(4000);
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it("stops when told to and only wakes on request", async () => {
    answer = "stop";
    const poller = startPolling(poll, { min: 4000, max: 30_000 });
    poller.wake();
    await wait(300_000);
    expect(poll).toHaveBeenCalledTimes(1);
    answer = "quiet";
    poller.wake();
    await wait(4000);
    expect(poll).toHaveBeenCalledTimes(2);
  });

  it("keeps going when woken during a poll that says stop", async () => {
    let finish: (result: PollResult) => void = () => {};
    poll.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const poller = startPolling(poll, { min: 4000, max: 30_000 });
    void poller.now();
    poller.wake();
    finish("stop");
    await wait(4000);
    expect(poll).toHaveBeenCalledTimes(2);
  });

  it("asks nothing in a hidden tab and asks once on return", async () => {
    startPolling(poll, { min: 180_000, max: 180_000, gap: 30_000 }).wake();
    page.show(false);
    await wait(3_600_000);
    expect(poll).not.toHaveBeenCalled();
    page.show(true);
    await wait(0);
    expect(poll).toHaveBeenCalledTimes(1);

    page.show(false);
    page.show(true);
    await wait(1000);
    expect(poll).toHaveBeenCalledTimes(1);
    await wait(30_000);
    expect(poll).toHaveBeenCalledTimes(2);
  });

  it("asks again when requested during a poll, and never after the end", async () => {
    const poller = startPolling(poll, { min: 4000, max: 4000 });
    void poller.now();
    void poller.now();
    await wait(0);
    expect(poll).toHaveBeenCalledTimes(2);
    poller.end();
    page.show(true);
    await wait(60_000);
    expect(poll).toHaveBeenCalledTimes(2);
  });
});

describe("mergeMessages", () => {
  const at = (id: string, minute: number) => ({
    id,
    at: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
  });

  it("puts a late reply before the message sent after it, once", () => {
    const mine = at("mine", 3);
    const reply = at("reply", 2);
    const merged = mergeMessages([at("first", 1), mine], [reply, mine]);
    expect(merged.map((m) => m.id)).toEqual(["first", "reply", "mine"]);
  });

  it("returns the same list when nothing is new", () => {
    const known = [at("a", 1)];
    expect(mergeMessages(known, [at("a", 1)])).toBe(known);
  });
});
