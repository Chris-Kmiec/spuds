"use client";

import { joinCommunity, leaveCommunity } from "../actions";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function JoinButton({
  communityId,
  slug,
  isMember,
  isOwner,
}: {
  communityId: string;
  slug: string;
  isMember: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (isOwner) {
    return <p className="text-sm text-soil-800/70">You lead this clan</p>;
  }

  return (
    <Button
      variant={isMember ? "outline" : "primary"}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = isMember
            ? await leaveCommunity(communityId, slug)
            : await joinCommunity(communityId, slug);
          // On success the action's response redraws the page; after a
          // failure, resync so the button shows the real state.
          if (res.error) router.refresh();
        })
      }
    >
      {pending ? "…" : isMember ? "Leave" : "Join clan"}
    </Button>
  );
}
