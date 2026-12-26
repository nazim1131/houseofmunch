import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ensureAreaSession } from "@/lib/route-guards";
import { privateHead } from "@/lib/seo";

/** Guard for every /manager/* page (the sign-in page stays open). Pages bring their own frame. */
export const Route = createFileRoute("/manager")({
  ssr: false,
  beforeLoad: ({ location }) => ensureAreaSession("manager", location.pathname),
  head: () => privateHead("Manager Portal — House of Munch", "Restricted store operations portal."),
  component: Outlet,
});
