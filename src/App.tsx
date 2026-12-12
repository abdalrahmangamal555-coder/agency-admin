import { lazy, Suspense, type ComponentType, type ReactElement } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Loading } from "./components/ui";
import { Placeholder } from "./pages/Placeholder";
import { NAV } from "./lib/nav";
import { AuthProvider } from "./lib/auth";
import { LoginScreen, SetupScreen } from "./components/LoginScreen";

const page = (load: () => Promise<{ default: ComponentType }>) => {
  const C = lazy(load);
  return <Suspense fallback={<Loading />}><C /></Suspense>;
};

/** Built tabs. Anything not listed here still shows its "coming soon" placeholder. */
const PAGES: Record<string, ReactElement> = {
  "/clients": page(() => import("./pages/clients/ClientsList")),
  "/money": page(() => import("./pages/money/MoneyPage")),
  "/ideation": page(() => import("./pages/ideation/IdeationPage")),
  "/thumbnails": page(() => import("./pages/thumbnails/ThumbnailsPage")),
  "/settings": page(() => import("./pages/settings/SettingsPage")),
  "/analytics": page(() => import("./pages/analytics/AnalyticsPage")),
  "/": page(() => import("./pages/dashboard/DashboardPage")),
  "/calendar": page(() => import("./pages/calendar/CalendarPage")),
  "/team": page(() => import("./pages/team/TeamPage")),
  "/leads": page(() => import("./pages/leads/LeadsPage")),
  "/onboarding": page(() => import("./pages/onboarding/OnboardingPage")),
};

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      ...NAV.map((item) => ({ path: item.path, element: PAGES[item.path] ?? <Placeholder item={item} /> })),
      { path: "/clients/:id", element: page(() => import("./pages/clients/ClientPage")) },
      { path: "*", element: <Placeholder item={NAV[0]} /> },
    ],
  },
]);

export default function App() {
  return (
    <AuthProvider fallback={(a) => (a.setupRequired ? <SetupScreen onDone={a.refresh} /> : <LoginScreen onDone={a.refresh} />)}>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
