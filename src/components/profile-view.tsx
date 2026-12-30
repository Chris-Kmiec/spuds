import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { badgesFor } from "@/lib/constants";
import type { GamingProfile, Profile, Review } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Check, MapPin, Star } from "lucide-react";

export type ProfileViewData = {
  profile: Profile;
  gamingProfile: GamingProfile | null;
  eventsHosted: number;
  eventsAttended: number;
  /** Parties a host checked this person in at. */
  showedUp: number;
  followers: number;
  avgRating: number;
  reviews: (Review & { reviewer: Profile })[];
};

/** Whether there's anything to put beside the identity card. */
export function hasProfileDetails({ gamingProfile: gp, reviews }: ProfileViewData) {
  return hasGames(gp) || reviews.length > 0;
}

function hasGames(gp: GamingProfile | null): gp is GamingProfile {
  return (
    !!gp &&
    [gp.favorite_games, gp.platforms, gp.play_styles, gp.availability].some(
      (list) => list.length > 0
    )
  );
}

/**
 * One column on phones. On wide windows who they are sits on the left, with
 * games and reviews beside it. `links` go under the identity card there, and
 * after the reviews on a phone.
 */
export function ProfileView({
  data,
  actions,
  links,
}: {
  data: ProfileViewData;
  actions?: React.ReactNode;
  links?: React.ReactNode;
}) {
  const { profile, gamingProfile: gp } = data;
  const name = profile.display_name ?? profile.username;
  const badges = badgesFor({
    eventsHosted: data.eventsHosted,
    eventsAttended: data.eventsAttended,
  });

  const wide = hasProfileDetails(data);

  return (
    <div
      data-page={wide ? "wide" : undefined}
      className={cn(
        "grid grid-cols-1 gap-4",
        wide &&
          "lg:grid-cols-[360px_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-8"
      )}
    >
      {/* identity */}
      <Card className="p-6 text-center">
        <Avatar
          src={profile.avatar_url}
          name={name}
          size="xl"
          className="mx-auto"
        />
        <h1 className="mt-3 font-display text-2xl font-extrabold">{name}</h1>
        <p className="text-sm text-soil-800/70">@{profile.username}</p>
        {profile.location && (
          <p className="mt-1 flex items-center justify-center gap-1 text-sm text-soil-800/70">
            <MapPin className="size-4" /> {profile.location}
          </p>
        )}
        {profile.bio && (
          <p className="mx-auto mt-3 max-w-sm">{profile.bio}</p>
        )}

        <div className="mt-4 flex justify-center gap-6 text-center">
          <Stat label="Attended" value={data.eventsAttended} />
          <Stat label="Hosted" value={data.eventsHosted} />
          <Stat label="Followers" value={data.followers} />
          {data.reviews.length > 0 && (
            <div>
              <p className="flex items-center gap-1 font-display text-xl font-extrabold">
                <Star className="size-4 fill-amber-400 text-amber-400" />
                {data.avgRating.toFixed(1)}
              </p>
              <p className="text-xs font-semibold text-soil-800/70">Rating</p>
            </div>
          )}
        </div>

        {(badges.length > 0 || data.showedUp > 0) && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {data.showedUp > 0 && (
              <Badge tone="positive">
                <Check className="size-4" /> Showed up to {data.showedUp}{" "}
                {data.showedUp === 1 ? "party" : "parties"}
              </Badge>
            )}
            {badges.map((b) => (
              <Badge key={b.label}>
                {b.emoji} {b.label}
              </Badge>
            ))}
          </div>
        )}

        {actions && <div className="mt-5">{actions}</div>}
      </Card>

      {wide && (
        <div className="space-y-4 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          {/* gaming identity */}
          {hasGames(gp) && (
            <Card className="space-y-4 p-5">
              <h2 className="font-display text-lg font-extrabold">
                Gaming identity
              </h2>
              {gp.favorite_games.length > 0 && (
                <IdentityRow label="Plays" items={gp.favorite_games} />
              )}
              {gp.platforms.length > 0 && (
                <IdentityRow label="On" items={gp.platforms} />
              )}
              {gp.play_styles.length > 0 && (
                <IdentityRow label="Style" items={gp.play_styles} />
              )}
              {gp.availability.length > 0 && (
                <IdentityRow label="Around" items={gp.availability} />
              )}
            </Card>
          )}

          {/* reviews */}
          {data.reviews.length > 0 && (
            <Card className="space-y-4 p-5">
              <h2 className="font-display text-lg font-extrabold">
                Reviews ({data.reviews.length})
              </h2>
              {data.reviews.map((r) => (
                <div
                  key={r.id}
                  className="border-b border-soil-800/5 pb-3 last:border-0 last:pb-0"
                >
                  <div className="flex items-center gap-2 text-sm">
                    <Avatar
                      src={r.reviewer?.avatar_url}
                      name={r.reviewer?.display_name ?? "Player"}
                      size="sm"
                    />
                    <span className="font-semibold">
                      {r.reviewer?.display_name ?? r.reviewer?.username}
                    </span>
                    <span className="flex items-center gap-0.5">
                      <Star className="size-4 fill-amber-400 text-amber-400" />
                      {r.rating}
                    </span>
                  </div>
                  {r.comment && (
                    <p className="mt-1.5 text-sm text-soil-800/70">{r.comment}</p>
                  )}
                  {r.tags.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {r.tags.map((t) => (
                        <Badge key={t}>{t}</Badge>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {links && <div className="space-y-4">{links}</div>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="font-display text-xl font-extrabold">{value}</p>
      <p className="text-xs font-semibold text-soil-800/70">{label}</p>
    </div>
  );
}

function IdentityRow({
  label,
  items,
}: {
  label: string;
  items: string[];
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-soil-800/70">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((i) => (
          <Badge key={i}>{i}</Badge>
        ))}
      </div>
    </div>
  );
}
