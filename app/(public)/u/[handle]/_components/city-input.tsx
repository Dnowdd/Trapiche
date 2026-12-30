"use client";

import { useEffect, useRef, useState } from "react";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { control } from "@/components/shared/form";
import { cn } from "@/lib/utils";

const DEBOUNCE_MS = 150;
const QUERY_MIN = 2;

export default function CityInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [cities, setCities] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const request = useRef<AbortController>(undefined);

  const stop = () => {
    clearTimeout(timer.current);
    request.current?.abort();
  };
  useEffect(() => stop, []);

  const suggest = (query: string) => {
    stop();
    if (query.trim().length < QUERY_MIN) {
      setCities([]);
      return;
    }
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      try {
        const res = await fetch(
          `/api/cities?${new URLSearchParams({ q: query.trim() })}`,
          { signal: controller.signal },
        );
        const found: string[] = res.ok ? (await res.json()).cities : [];
        if (!controller.signal.aborted) setCities(found);
      } catch {
        if (!controller.signal.aborted) setCities([]);
      }
    }, DEBOUNCE_MS);
  };

  return (
    <Autocomplete.Root
      items={cities}
      filter={null}
      value={value}
      onValueChange={(next, { reason }) => {
        onChange(next);
        if (reason === "item-press") {
          stop();
          setCities([]);
        } else suggest(next);
      }}
    >
      <Autocomplete.Input
        id={id}
        maxLength={60}
        placeholder="Recife, PE"
        className={cn(control, "h-11")}
      />
      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={6} className="z-60 outline-none">
          <Autocomplete.Popup
            className={cn(
              "w-(--anchor-width) max-h-[min(var(--available-height),18rem)] overflow-y-auto overscroll-contain rounded-[14px] border border-[rgba(var(--ink-rgb),0.12)] bg-(--cream-card) p-1.5 shadow-[0_20px_50px_-20px_rgba(var(--shadow-rgb),0.45)]",
              cities.length === 0 && "hidden",
            )}
          >
            <Autocomplete.List>
              {(city: string) => (
                <Autocomplete.Item
                  key={city}
                  value={city}
                  className="cursor-pointer select-none rounded-[10px] px-3 py-2.5 text-[14px] text-(--ink-2) outline-none data-highlighted:bg-(--yellow-soft) data-highlighted:text-(--ink)"
                >
                  {city}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
