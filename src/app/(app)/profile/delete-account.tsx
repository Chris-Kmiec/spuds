"use client";

import { deleteAccount } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDialogFocus } from "@/lib/use-dialog-focus";
import { useId, useState, useTransition } from "react";

/**
 * "Delete account", at the bottom of the profile editor. Deleting is
 * permanent and takes other people's party plans with it, so the dialog says
 * exactly what goes and asks for the username before the button works.
 */
export function DeleteAccount({ username }: { username: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fieldId = useId();
  const close = () => {
    if (pending) return;
    setOpen(false);
    setTyped("");
    setError(null);
  };
  const ref = useDialogFocus<HTMLDivElement>(open, close);
  const matches = typed.trim().replace(/^@/, "").toLowerCase() === username.toLowerCase();

  function confirm() {
    setError(null);
    startTransition(async () => {
      // On success the action signs out and leaves this page.
      const result = await deleteAccount(typed.trim().replace(/^@/, ""));
      if (result?.error) setError(result.error);
    });
  }

  return (
    <>
      <div className="border-t border-soil-800/10 pt-3 text-center">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-sm font-semibold text-soil-800/70 hover:text-red-600 hover:underline"
        >
          Delete account
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-soil-900/40 sm:items-center"
          onClick={close}
        >
          <div
            ref={ref}
            tabIndex={-1}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            aria-describedby="delete-what"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-left shadow-xl sm:max-w-md sm:rounded-3xl"
          >
            <h2 id="delete-title" className="font-display text-xl font-extrabold">
              Delete your account?
            </h2>
            <div id="delete-what" className="mt-2 space-y-2 text-sm text-soil-800/70">
              <p>This can&apos;t be undone. It permanently deletes:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>your profile, photos and gaming profile</li>
                <li>
                  parties you host, including upcoming ones. Their guests are
                  told they&apos;re cancelled.
                </li>
                <li>your RSVPs, messages, reviews and follows</li>
              </ul>
              <p>
                Clans you started pass to another member. Reports are kept for
                safety, without your account attached.
              </p>
            </div>
            <label htmlFor={fieldId} className="mt-4 block text-sm font-semibold">
              Type your username, {username}, to confirm
            </label>
            <Input
              id={fieldId}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="mt-1"
            />
            {error && (
              <p role="alert" className="mt-3 text-sm font-semibold text-red-600">
                {error}
              </p>
            )}
            <div className="mt-5 flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={close} disabled={pending}>
                Keep my account
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                onClick={confirm}
                disabled={!matches || pending}
              >
                {pending ? "Deleting…" : "Delete account"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
