import { ChatList, ChatListSkeleton } from "./chat-list";
import { ChatPanes } from "./chat-panes";
import { Suspense, type ReactNode } from "react";

export default function MessagesLayout({ children }: { children: ReactNode }) {
  return (
    <ChatPanes
      list={
        <Suspense fallback={<ChatListSkeleton />}>
          <ChatList />
        </Suspense>
      }
    >
      {children}
    </ChatPanes>
  );
}
