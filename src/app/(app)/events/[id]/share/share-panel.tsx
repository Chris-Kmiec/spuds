"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Check, Link2, Share } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * The ready-to-send invite. The link goes on its own last line so chat
 * apps unfurl it into the preview card above.
 *
 * Two actions only: Share opens the device's own share sheet (iOS,
 * Android, or the browser's), and Copy link. Where there's no share sheet,
 * Share copies the whole invite instead.
 */
export function SharePanel({
  title,
  pitch,
  url,
}: {
  title: string;
  pitch: string;
  url: string;
}) {
  const [message, setMessage] = useState(`${pitch}\n${url}`);
  const [copied, setCopied] = useState<"invite" | "link" | null>(null);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === "function"), []);

  async function copy(what: "invite" | "link") {
    const text = what === "invite" ? message : url;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2500);
    } catch {
      window.prompt("Copy this", text);
    }
  }

  async function share() {
    if (!canShare) return copy("invite");
    try {
      // The message already ends with the link, so it isn't passed twice.
      await navigator.share({ title, text: message });
    } catch (e) {
      // Dismissing the share sheet is fine; anything else falls back.
      if ((e as Error).name !== "AbortError") await copy("invite");
    }
  }

  return (
    <div className="space-y-3">
      <label className="block space-y-1">
        <span className="text-sm font-semibold">Your invite</span>
        <Textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="min-h-28"
          maxLength={600}
        />
      </label>

      <Button className="w-full" size="lg" onClick={share}>
        {copied === "invite" ? (
          <>
            <Check className="size-5" /> Invite copied
          </>
        ) : (
          <>
            <Share className="size-5" /> Share
          </>
        )}
      </Button>

      <Button variant="outline" className="w-full" onClick={() => copy("link")}>
        {copied === "link" ? (
          <>
            <Check className="size-4" /> Link copied
          </>
        ) : (
          <>
            <Link2 className="size-4" /> Copy link
          </>
        )}
      </Button>
    </div>
  );
}
