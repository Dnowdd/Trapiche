const EVENT = "trapiche-finished";

export interface Finish {
  bookId: string;
  wasReading: boolean;
}

export function announceFinish(finish: Finish) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: finish }));
}

export function onFinish(listener: (finish: Finish) => void) {
  const handle = (e: Event) => listener((e as CustomEvent<Finish>).detail);
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
