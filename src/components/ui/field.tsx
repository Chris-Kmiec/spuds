import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/**
 * A form field with its label above and optional hint below, so the question
 * stays visible after someone starts typing (placeholders vanish).
 */
export function Field({
  label,
  hint,
  optional,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="block text-sm font-semibold">
        {label}
        {optional && (
          <span className="font-normal text-soil-800/60"> (optional)</span>
        )}
      </span>
      {children}
      {hint && <span className="block text-xs text-soil-800/60">{hint}</span>}
    </label>
  );
}
