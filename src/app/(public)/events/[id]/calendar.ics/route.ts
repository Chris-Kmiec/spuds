import { partyIcs } from "@/lib/calendar";
import { getPartyLocation } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

/**
 * GET /events/:id/calendar.ics — the party as a calendar file. Opening it on
 * an iPhone or Mac offers "Add to Calendar"; Outlook and most Android
 * calendars import it too. The exact address is only included for viewers
 * the database lets see it (the host and confirmed guests).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: party } = await supabase
    .from("events")
    .select("id, title, description, start_time, end_time, location_name, area, status")
    .eq("id", id)
    .maybeSingle();
  if (!party || party.status === "cancelled") {
    return new NextResponse("Party not found", { status: 404 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const location = user ? await getPartyLocation(id) : null;

  const ics = partyIcs({
    id: party.id,
    title: party.title,
    description: party.description,
    start_time: party.start_time,
    end_time: party.end_time,
    location_name: party.location_name,
    place: location?.address ?? party.area,
  });

  const filename = party.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "party";
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${filename}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
