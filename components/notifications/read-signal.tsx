"use client";

import { useEffect } from "react";

const EVENT = "trapiche:notifications-read";

export function onNotificationsRead(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export default function ReadSignal() {
  useEffect(() => {
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return null;
}
