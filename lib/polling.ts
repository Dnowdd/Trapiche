export type PollResult = "news" | "quiet" | "stop";

interface PollOptions {
  min: number;
  max: number;
  gap?: number;
}

const visible = () => document.visibilityState === "visible";

export function startPolling(
  poll: () => Promise<PollResult>,
  { min, max, gap = min }: PollOptions,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delay = min;
  let last = Date.now();
  let running = false;
  let woken = false;
  let again = false;
  let ended = false;

  const schedule = (ms: number) => {
    clearTimeout(timer);
    if (!ended && visible()) timer = setTimeout(now, ms);
  };

  async function now(): Promise<void> {
    clearTimeout(timer);
    if (ended || !visible()) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    woken = again = false;
    const result = await poll().catch(() => "quiet" as const);
    running = false;
    last = Date.now();
    if (again) return now();
    if (result === "stop" && !woken) return;
    delay =
      woken || result === "news" ? min : Math.min(Math.round(delay * 1.5), max);
    schedule(delay);
  }

  const wake = () => {
    woken = true;
    delay = min;
    if (!running) schedule(delay);
  };

  const onVisibility = () => {
    if (visible()) schedule(Math.max(0, gap - (Date.now() - last)));
    else clearTimeout(timer);
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    now,
    wake,
    end() {
      ended = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
