"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons";
import { blockUser, submitReport, unblockUser } from "@/lib/safety-actions";
import { useDialogFocus } from "@/lib/use-dialog-focus";
import { cn } from "@/lib/utils";
import { Ban, Flag, MoreHorizontal, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/**
 * Report form. A bottom sheet on phones, a centred card from 640px up.
 * Reports a person, a party, or both (a party report also names its host).
 */
export function ReportSheet({
  open,
  onClose,
  reportedUserId,
  eventId,
  subject,
  offerBlock,
}: {
  open: boolean;
  onClose: () => void;
  reportedUserId?: string | null;
  eventId?: string | null;
  /** "this party" or "@name", used in the heading */
  subject: string;
  /** show "Also block" (only when reporting a person you haven't blocked) */
  offerBlock: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  /** null until a block was asked for, then whether it worked */
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition();
  const dialogRef = useDialogFocus<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  /** The report is already in by now, so a failed block is told and retried on its own. */
  async function block() {
    if (!reportedUserId) return;
    const res = await blockUser(reportedUserId, path).catch(() => ({ error: "failed" }));
    setBlocked(!res.error);
  }

  function submit() {
    if (!reason) return setError("Pick a reason.");
    setError(null);
    startTransition(async () => {
      const res = await submitReport({ reportedUserId, eventId, reason, details });
      if (res.error) return setError(res.error);
      if (alsoBlock) await block();
      setDone(true);
      router.refresh();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-soil-900/40 sm:items-center"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-surface p-5 text-left pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:max-w-md sm:rounded-3xl"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id="report-title" className="font-display text-xl font-extrabold">
            {done ? "Thanks for telling us" : `Report ${subject}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-m-1 rounded-full p-1 text-soil-800/70 hover:text-soil-800"
          >
            <X className="size-5" />
          </button>
        </div>

        {done ? (
          <div className="space-y-4">
            <p className="text-soil-800/70">
              We read every report and will look into it. They won&apos;t
              know it was you.
              {blocked ? " You've also blocked them." : ""}
            </p>
            {blocked === false && (
              <div className="space-y-2">
                <p role="alert" className="text-sm font-semibold text-red-600">
                  We couldn&apos;t block them, so they can still reach you.
                </p>
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      await block();
                      router.refresh();
                    })
                  }
                >
                  {pending ? "Blocking…" : "Try blocking again"}
                </Button>
              </div>
            )}
            <p className="text-sm text-soil-800/70">
              If you&apos;re in danger right now, call 911.
            </p>
            <Button className="w-full" onClick={onClose}>
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm text-soil-800/70">
                What&apos;s going on? They won&apos;t know who reported them.
              </legend>
              {REPORT_REASONS.map((r) => (
                <label
                  key={r.value}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold",
                    reason === r.value
                      ? "border-spud-400 bg-spud-400/5"
                      : "border-soil-800/10"
                  )}
                >
                  <input
                    type="radio"
                    name="reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="accent-spud-400"
                  />
                  {r.label}
                </label>
              ))}
            </fieldset>

            <label className="block">
              <span className="mb-1 block text-sm font-semibold">
                Anything else? (optional)
              </span>
              <Textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={1000}
                placeholder="What happened, and when"
              />
            </label>

            {offerBlock && reportedUserId && (
              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(e) => setAlsoBlock(e.target.checked)}
                  className="size-4 accent-spud-400"
                />
                Also block them
              </label>
            )}

            {error && (
              <p role="alert" className="text-sm font-semibold text-red-600">
                {error}
              </p>
            )}

            <Button className="w-full" onClick={submit} disabled={pending}>
              {pending ? "Sending…" : "Send report"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** "More" menu on someone else's profile: Report and Block / Unblock. */
export function ProfileSafetyMenu({
  targetId,
  name,
  blockedByMe,
}: {
  targetId: string;
  name: string;
  blockedByMe: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  const blockRef = useDialogFocus<HTMLDivElement>(confirmBlock, () => setConfirmBlock(false));

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) =>
      ref.current && !ref.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  function toggleBlock(block: boolean) {
    setError(null);
    startTransition(async () => {
      const res = block
        ? await blockUser(targetId, path)
        : await unblockUser(targetId, path);
      if (res.error) return setError(res.error);
      setConfirmBlock(false);
      router.refresh();
    });
  }

  return (
    <div ref={ref} className="relative">
      <Button
        variant="outline"
        size="sm"
        aria-label="More"
        aria-expanded={menu}
        onClick={() => setMenu((m) => !m)}
      >
        <MoreHorizontal className="size-4" />
      </Button>

      {menu && (
        <div className="absolute right-0 top-full z-20 mt-2 w-44 overflow-hidden rounded-2xl border border-soil-800/10 bg-surface py-1 text-left shadow-lg">
          <button
            type="button"
            className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-semibold hover:bg-cream-100"
            onClick={() => {
              setMenu(false);
              setReporting(true);
            }}
          >
            <Flag className="size-4" /> Report
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-cream-100"
            onClick={() => {
              setMenu(false);
              if (blockedByMe) toggleBlock(false);
              else setConfirmBlock(true);
            }}
          >
            <Ban className="size-4" /> {blockedByMe ? "Unblock" : "Block"}
          </button>
        </div>
      )}

      {confirmBlock && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-soil-900/40 sm:items-center"
          onClick={() => setConfirmBlock(false)}
        >
          <div
            ref={blockRef}
            tabIndex={-1}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="block-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-left shadow-xl sm:max-w-md sm:rounded-3xl"
          >
            <h2 id="block-title" className="font-display text-xl font-extrabold">
              Block {name}?
            </h2>
            <p className="mt-2 text-soil-800/70">
              You won&apos;t see each other&apos;s parties or messages, and
              neither of you can RSVP to the other&apos;s parties or follow
              each other. If they&apos;re going to one of your parties,
              they&apos;ll be taken off the list. They won&apos;t be told.
            </p>
            {error && (
              <p role="alert" className="mt-3 text-sm font-semibold text-red-600">
                {error}
              </p>
            )}
            <div className="mt-5 flex gap-2">
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => setConfirmBlock(false)}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                onClick={() => toggleBlock(true)}
                disabled={pending}
              >
                {pending ? "Blocking…" : "Block"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ReportSheet
        open={reporting}
        onClose={() => setReporting(false)}
        reportedUserId={targetId}
        subject={name}
        offerBlock={!blockedByMe}
      />
    </div>
  );
}

/** Quiet "Report this party" link at the bottom of a party page. */
export function ReportPartyLink({
  eventId,
  hostId,
  signedIn,
}: {
  eventId: string;
  hostId: string;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() =>
          signedIn
            ? setOpen(true)
            : router.push(`/login?next=${encodeURIComponent(`/events/${eventId}`)}`)
        }
        className="inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-soil-800/70 hover:text-soil-800"
      >
        <Flag className="size-4" /> Report this party
      </button>
      <ReportSheet
        open={open}
        onClose={() => setOpen(false)}
        reportedUserId={hostId}
        eventId={eventId}
        subject="this party"
        offerBlock
      />
    </>
  );
}
