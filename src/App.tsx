import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Placeholder } from "./pages/Placeholder";
import { SystemStatus } from "./pages/SystemStatus";
import { NAV } from "./lib/nav";

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      ...NAV.map((item) => ({
        path: item.path,
        element: <Placeholder item={item}>{item.path === "/settings" && <SystemStatus />}</Placeholder>,
      })),
      { path: "*", element: <Placeholder item={NAV[0]} /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
