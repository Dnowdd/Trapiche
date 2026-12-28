import { useId, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FieldName } from "./types";

interface FieldProps {
  name: FieldName;
  label: string;
  icon: ReactNode;
  type?: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  toggle?: boolean;
  onToggle?: () => void;
  shown?: boolean;
  autoComplete?: string;
  error?: string;
  foot?: ReactNode;
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="m-0 mt-1.5 text-[12px] text-(--danger) leading-normal"
    >
      {message}
    </p>
  );
}

export default function Field({
  name,
  label,
  icon,
  type = "text",
  placeholder,
  value,
  onChange,
  toggle,
  onToggle,
  shown,
  autoComplete,
  error,
  foot,
}: FieldProps) {
  const id = useId();
  return (
    <div className="mb-4 min-w-0">
      <label
        htmlFor={id}
        className="block font-mono text-[10px] text-(--ink-3) tracking-[0.06em] uppercase mb-1"
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <span className="absolute left-3.5 text-(--ink-4) flex pointer-events-none">
          {icon}
        </span>
        <input
          id={id}
          name={name}
          type={toggle ? (shown ? "text" : "password") : type}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoCapitalize={name === "name" ? undefined : "none"}
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            "w-full h-12 rounded-[10px] border-[1.5px] border-[rgba(var(--ink-rgb),0.14)] bg-(--cream-card) pl-10.5 text-[14px] text-(--ink-2) outline-none focus:border-(--ink-3) focus:bg-(--cream-card) focus:shadow-[0_0_0_4px_rgba(255,231,103,0.35)] placeholder:text-(--ink-4) transition-[border-color,box-shadow,background] duration-150",
            toggle ? "pr-11.5" : "pr-4",
            error && "border-(--danger) focus:border-(--danger)",
          )}
        />
        {toggle && (
          <button
            type="button"
            className="absolute right-2 text-(--ink-4) cursor-pointer flex p-2 rounded-[6px] transition-[color,background] duration-120 hover:text-(--ink-2) hover:bg-[rgba(var(--ink-rgb),0.06)]"
            onClick={onToggle}
            aria-label={shown ? "Ocultar senha" : "Mostrar senha"}
          >
            {shown ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      <FieldError id={`${id}-error`} message={error} />
      {foot}
    </div>
  );
}
