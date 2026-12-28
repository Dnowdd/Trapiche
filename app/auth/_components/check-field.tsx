import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Check } from "./icons";
import { FieldError } from "./field";

interface CheckFieldProps {
  name: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string;
  className?: string;
  children: ReactNode;
}

export default function CheckField({
  name,
  checked,
  onChange,
  error,
  className,
  children,
}: CheckFieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label className="relative flex items-start gap-2.5 text-[13px] text-(--ink-3) leading-normal cursor-pointer">
        <input
          type="checkbox"
          name={name}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="peer sr-only"
        />
        <span
          className={cn(
            "w-4.5 h-4.5 rounded-[8px] border-[1.5px] border-[rgba(var(--ink-rgb),0.3)] shrink-0 mt-px flex items-center justify-center transition-[background,border-color] duration-120 text-(--ink) peer-checked:bg-(--yellow) peer-checked:border-(--yellow-deep) [&_svg]:w-2.75 [&_svg]:h-2.75 [&_svg]:opacity-0 peer-checked:[&_svg]:opacity-100",
            error && "border-(--danger)",
          )}
        >
          <Check />
        </span>
        <span>{children}</span>
      </label>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
