import { calendarLocation, icsFilename, partyIcs } from "@/lib/calendar";
import { createClient, getUserId } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";

/**
 * The party as an .ics file, for Apple Calendar and anything else that reads
 * one. Only the host and going guests get it, because it carries the street
 * address; the address itself comes from a table the database only shows to
 * those same people.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  // Who is asking, from the cookie's verified token. What they get to see
  // is still the database's call: the address row is only readable by the
  // host and going guests.
  const userId = await getUserId();
  if (!userId) return new NextResponse("Not found", { status: 404 });
  const user = { id: userId };

  const { data: party } = await supabase
    .from("events")
    .select(
      "id, host_id, title, start_time, end_time, location_name, area, status, host:profiles!events_host_id_fkey(display_name, username)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!party) return new NextResponse("Not found", { status: 404 });

  if (party.host_id !== user.id) {
    const { data: mine } = await supabase
      .from("event_attendees")
      .select("status")
      .eq("event_id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (mine?.status !== "going") return new NextResponse("Not found", { status: 404 });
  }

  const { data: place } = await supabase
    .from("event_locations")
    .select("address")
    .eq("event_id", id)
    .maybeSingle();

  const host = party.host as unknown as { display_name: string | null; username: string } | null;
  const origin =
    process.env.VERCEL_ENV === "production" ? "https://getspuds.com" : request.nextUrl.origin;
  const ics = partyIcs({
    id: party.id,
    title: party.title,
    start_time: party.start_time,
    end_time: party.end_time,
    location: calendarLocation(party.location_name, place?.address, party.area),
    hostName: host?.display_name || host?.username || null,
    url: `${origin}/events/${party.id}`,
    cancelled: party.status === "cancelled",
  });

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${icsFilename(party.title)}"`,
      // It holds a private address: never cache it anywhere shared.
      "Cache-Control": "private, no-store",
    },
  });
}
