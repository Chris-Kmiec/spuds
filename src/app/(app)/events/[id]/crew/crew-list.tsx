"use client";

import { followMany, startDm, toggleFollow } from "@/app/(app)/profile/actions";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Profile } from "@/lib/types";
import { MessageCircle, UserCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

type Member = Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;

export function CrewList({
  members,
  hostId,
  initiallyFollowing,
}: {
  members: Member[];
  hostId: string;
  initiallyFollowing: string[];
}) {
  const [following, setFollowing] = useState(new Set(initiallyFollowing));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const notYet = members.filter((m) => !following.has(m.id));

  function run(key: string, work: () => Promise<{ error?: string }>, onOk: () => void) {
    setError(null);
    setBusy(key);
    startTransition(async () => {
      const res = await work();
      if (res?.error) setError(res.error);
      else onOk();
      setBusy(null);
    });
  }

  return (
    <Card className="space-y-4 p-5">
      {members.map((m) => {
        const name = m.display_name ?? m.username;
        const isFollowing = following.has(m.id);
        return (
          <div key={m.id} className="flex items-center gap-3">
            <Link href={`/profile/${m.username}`} prefetch={false} className="shrink-0">
              <Avatar src={m.avatar_url} name={name} size="md" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link
                href={`/profile/${m.username}`}
                prefetch={false}
                className="block truncate font-semibold hover:text-spud-500"
              >
                {name}
              </Link>
              {m.id === hostId && <Badge>Host</Badge>}
            </div>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Message ${name}`}
              disabled={busy !== null}
              onClick={() => run(`dm:${m.id}`, () => startDm(m.id), () => {})}
            >
              <MessageCircle className="size-4" />
            </Button>
            <Button
              variant={isFollowing ? "outline" : "primary"}
              size="sm"
              disabled={busy !== null}
              onClick={() =>
                run(
                  m.id,
                  () => toggleFollow(m.id, m.username),
                  () =>
                    setFollowing((s) => {
                      const next = new Set(s);
                      if (isFollowing) next.delete(m.id);
                      else next.add(m.id);
                      return next;
                    }),
                )
              }
            >
              {isFollowing ? (
                <>
                  <UserCheck className="size-4" /> Following
                </>
              ) : (
                <>
                  <UserPlus className="size-4" /> Follow
                </>
              )}
            </Button>
          </div>
        );
      })}

      {notYet.length > 1 && (
        <Button
          className="w-full"
          disabled={busy !== null}
          onClick={() =>
            run(
              "all",
              () => followMany(notYet.map((m) => m.id)),
              () =>
                setFollowing(
                  (s) => new Set([...s, ...notYet.map((m) => m.id)]),
                ),
            )
          }
        >
          <UserPlus className="size-4" />
          {busy === "all" ? "Following…" : `Follow everyone (${notYet.length})`}
        </Button>
      )}

      {error && <p className="text-xs text-red-500">{error}</p>}
    </Card>
  );
}
