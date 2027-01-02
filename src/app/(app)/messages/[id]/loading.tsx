import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

/** The shape of a chat: who it's with, a few messages, the message box. */
export default function Loading() {
  return (
    <div data-page="split" className="chat-shell flex flex-col">
      <LoadingLabel>Loading chat</LoadingLabel>
      <div className="-mx-4 border-b border-soil-800/5 px-4 py-3">
        <div className="mx-auto flex h-11 max-w-3xl items-center gap-3">
          <Skeleton className="size-10 rounded-full lg:hidden" />
          <Skeleton className="h-6 w-48" />
        </div>
      </div>
      <div className="chat-scroll flex flex-col">
        <div className="mx-auto w-full max-w-3xl flex-1 space-y-3 overflow-hidden py-4">
          <Skeleton className="ml-auto h-20 w-3/5" />
          <Skeleton className="ml-10 h-14 w-1/2" />
          <Skeleton className="ml-10 h-14 w-3/5" />
        </div>
        <div className="border-t border-soil-800/5 py-3 lg:-mx-4 lg:px-4">
          <div className="mx-auto flex max-w-3xl gap-2">
            <Skeleton className="h-12 flex-1" />
            <Skeleton className="h-12 w-13" />
          </div>
        </div>
      </div>
    </div>
  );
}
