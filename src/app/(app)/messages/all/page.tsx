import { ChatList } from "../chat-list";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "All conversations" };

/**
 * The whole inbox, for the few people with more chats than the list beside
 * a conversation shows. The list in the layout can't read a query string,
 * so "Show all" is its own route; it takes the chat pane like an open chat.
 */
export default function AllConversationsPage() {
  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="All conversations"
        as="h2"
        back={{ href: "/messages", label: "Back to messages" }}
      />
      <ChatList showAll />
    </div>
  );
}
