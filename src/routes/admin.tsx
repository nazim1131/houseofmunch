import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ensureAreaSession } from "@/lib/route-guards";
import { privateHead } from "@/lib/seo";

/** Guard for every /admin/* page (the sign-in page stays open). Pages bring their own frame. */
export const Route = createFileRoute("/admin")({
  ssr: false,
  beforeLoad: ({ location }) => ensureAreaSession("admin", location.pathname),
  head: () => privateHead("Admin Portal — House of Munch", "Restricted owner administration area."),
  component: Outlet,
});
