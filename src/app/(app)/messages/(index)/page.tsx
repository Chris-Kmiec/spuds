import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Messages" };

/** The list is in the layout. This fills the space beside it on wide windows
 *  until a chat is picked; phones and people with no chats don't see it. */
export default function MessagesPage() {
  return <EmptyState title="Pick a chat" className="w-full max-w-sm" />;
}
