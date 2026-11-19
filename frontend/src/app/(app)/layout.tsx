import { Sidebar } from "@/components/shell/sidebar";
import { SyncAgent } from "@/components/sync-agent";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      <SyncAgent />
    </div>
  );
}
