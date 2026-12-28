import { Mascot } from "@/components/brand";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/**
 * An empty list, said once: Spud, one line that names what's missing, and
 * (when the person can do something about it) a link or button. Nothing
 * motivational.
 */
export function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title: string;
  /** One short sentence at most. */
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("p-8 text-center", className)}>
      <Mascot className="mx-auto size-16" />
      <p className="mt-3 font-display text-lg font-extrabold">{title}</p>
      {children && <p className="mt-1 text-sm text-soil-800/70">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </Card>
  );
}
