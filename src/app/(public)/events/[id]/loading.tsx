import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl">
      <LoadingLabel>Loading party</LoadingLabel>
      <Skeleton className="h-56 rounded-none md:mt-6 md:h-80 md:rounded-card" />
      <div className="space-y-3 px-4 pt-6 md:px-0">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-2/5" />
        <div className="pt-6">
          <Skeleton className="h-24" />
        </div>
      </div>
    </div>
  );
}
