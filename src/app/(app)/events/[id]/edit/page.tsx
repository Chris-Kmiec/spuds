import { EditEventForm } from "./edit-form";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { EventRow } from "@/lib/types";
import { notFound, redirect } from "next/navigation";

export const metadata = { title: "Edit party" };

export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  // The viewer and the party don't depend on each other; the checks below
  // still run, in the same order, before anything renders.
  const [{ userId }, { data: event }] = await Promise.all([
    getCurrentProfile(),
    supabase.from("events").select("*").eq("id", id).maybeSingle(),
  ]);

  if (!event) notFound();
  // Only the host can edit; everyone else goes back to the party.
  if (event.host_id !== userId) redirect(`/events/${id}`);

  // The address is read only once the viewer is known to be the host.
  // Saving writes the address back, so opening the form without it would
  // erase it. If the read fails, show the error page instead.
  const { data: location, error } = await supabase
    .from("event_locations")
    .select("address")
    .eq("event_id", id)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the party's address: ${error.message}`);
  return (
    <EditEventForm
      event={event as EventRow}
      address={location?.address ?? null}
    />
  );
}
