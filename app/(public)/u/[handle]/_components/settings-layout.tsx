import type { ReactNode } from "react";

export const settingsForm = "flex flex-1 flex-col";

export const settingsTitle = "m-0 p-0 text-[16px] font-bold text-(--ink)";

export function SettingsFooter({ children }: { children: ReactNode }) {
  return (
    <div className="sticky -bottom-6 sm:-bottom-9 z-20 mt-auto pt-6 pointer-events-none -mx-5 -mb-6 sm:-mx-9 sm:-mb-9">
      <div className="pointer-events-auto flex items-center justify-end gap-2.5 border-t border-(--rule) bg-(--cream) px-5 py-3.5 sm:px-9">
        {children}
      </div>
    </div>
  );
}
