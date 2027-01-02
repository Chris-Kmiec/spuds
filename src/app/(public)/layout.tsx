import { AppNav } from "@/components/app-nav";
import { getCurrentProfile } from "@/lib/data";

/**
 * Pages anyone with a link can open. Signed-in players get the normal app
 * shell; visitors get the page alone, and each page offers its own way in.
 */
export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await getCurrentProfile();

  return (
    <div className="min-h-dvh bg-cream-50">
      <main
        className={`mx-auto max-w-xl px-4 lg:max-w-6xl lg:px-8 ${userId ? "pb-nav pt-top-nav" : "pb-safe pt-4"}`}
      >
        {children}
      </main>
      {userId && <AppNav userId={userId} />}
    </div>
  );
}
