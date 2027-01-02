"use client";

import { startDm, toggleFollow } from "../actions";
import { ProfileSafetyMenu } from "@/components/safety";
import { Button } from "@/components/ui/button";
import { MessageCircle, UserMinus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function PublicProfileActions({
  targetId,
  username,
  name,
  isFollowing,
  blockedByMe,
  blocked,
}: {
  targetId: string;
  username: string;
  name: string;
  isFollowing: boolean;
  /** the viewer blocked this person */
  blockedByMe: boolean;
  /** blocked in either direction: no following or messaging */
  blocked: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (blocked) {
    return (
      <div className="flex flex-col items-center gap-2">
        <div className="flex justify-center gap-2">
          <p className="self-center text-sm text-soil-800/70">
            {blockedByMe
              ? `You blocked ${name}.`
              : "You can't follow or message this person."}
          </p>
          <ProfileSafetyMenu
            targetId={targetId}
            name={name}
            blockedByMe={blockedByMe}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex justify-center gap-2">
        <Button
          variant={isFollowing ? "outline" : "primary"}
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await toggleFollow(targetId, username, !isFollowing);
              if (res.error) {
                // The action's own response already redrew the page; a refresh
                // is only needed to resync after a failure.
                setError(res.error);
                router.refresh();
              }
            })
          }
        >
          {isFollowing ? (
            <>
              <UserMinus className="size-4" /> Following
            </>
          ) : (
            <>
              <UserPlus className="size-4" /> Follow
            </>
          )}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await startDm(targetId);
              if (res?.error) setError(res.error);
            })
          }
        >
          <MessageCircle className="size-4" /> Message
        </Button>
        <ProfileSafetyMenu
          targetId={targetId}
          name={name}
          blockedByMe={blockedByMe}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
