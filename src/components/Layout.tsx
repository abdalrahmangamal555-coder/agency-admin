import { Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { Background } from "./Background";
import { NAV } from "../lib/nav";
import { usePersistentBool } from "../lib/theme";
import { FeatureBanner, WelcomeModal } from "./Welcome";

/** Chat-style pages that manage their own full-height layout. */
const FULL_BLEED = ["/ideation", "/thumbnails"];

export function Layout() {
  const [collapsed, setCollapsed] = usePersistentBool("sidebar-collapsed", false);
  const { pathname } = useLocation();
  const current = NAV.find((n) => (n.path === "/" ? pathname === "/" : pathname.startsWith(n.path)));

  return (
    <div className="flex h-full">
      <Background />
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar title={current?.label ?? "Agency Admin"} />
        <FeatureBanner />
        <WelcomeModal />
        {FULL_BLEED.some((p) => pathname.startsWith(p)) ? (
          <main key={pathname.split("/")[1]} className="page-in relative flex min-h-0 flex-1">
            <Outlet />
          </main>
        ) : (
          <main className="flex-1 overflow-y-auto">
            <div key={pathname} className="page-in mx-auto max-w-6xl px-8 py-10">
              <Outlet />
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
