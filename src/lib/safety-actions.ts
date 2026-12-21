"use server";

import { sendReportEmail } from "@/lib/email";
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { userMessage } from "@/lib/errors";

export async function blockUser(targetId: string, path: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };
  if (user.id === targetId) return { error: "That's you!" };

  const { error } = await supabase
    .from("blocks")
    .upsert(
      { blocker_id: user.id, blocked_id: targetId },
      { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true }
    );
  if (error) return { error: userMessage(error) };

  revalidatePath(path);
  revalidatePath("/discover");
  revalidatePath("/messages");
  return {};
}

export async function unblockUser(targetId: string, path: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  const { error } = await supabase
    .from("blocks")
    .delete()
    .eq("blocker_id", user.id)
    .eq("blocked_id", targetId);
  if (error) return { error: userMessage(error) };

  revalidatePath(path);
  revalidatePath("/discover");
  revalidatePath("/messages");
  return {};
}

export async function submitReport(input: {
  reportedUserId?: string | null;
  eventId?: string | null;
  reason: ReportReason;
  details: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };
  if (!REPORT_REASONS.some((r) => r.value === input.reason))
    return { error: "Pick a reason." };
  if (!input.reportedUserId && !input.eventId)
    return { error: "Nothing to report." };

  const details = input.details.trim().slice(0, 1000) || null;
  const { error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    reported_user_id: input.reportedUserId ?? null,
    event_id: input.eventId ?? null,
    reason: input.reason,
    details,
  });
  if (error) return { error: userMessage(error) };

  // Best effort: the report is already saved if the email fails.
  await sendReportEmail({
    reason:
      REPORT_REASONS.find((r) => r.value === input.reason)?.label ??
      input.reason,
    details,
    reportedUserId: input.reportedUserId ?? null,
    eventId: input.eventId ?? null,
  }).catch(() => undefined);

  return {};
}
