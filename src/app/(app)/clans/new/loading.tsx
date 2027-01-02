import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

/** The shape of the new clan form. */
export default function Loading() {
  return (
    <div className="space-y-5">
      <LoadingLabel>Loading form</LoadingLabel>
      <div className="flex items-center gap-3 pt-2">
        <Skeleton className="size-10 rounded-full" />
        <Skeleton className="h-7 w-32" />
      </div>
      {["h-12", "h-24", "h-12"].map((field, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className={field} />
        </div>
      ))}
    </div>
  );
}
