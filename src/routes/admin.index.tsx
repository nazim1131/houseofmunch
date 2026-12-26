import { createFileRoute, redirect } from "@tanstack/react-router";

/** /admin opens the dashboard. */
export const Route = createFileRoute("/admin/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/dashboard" });
  },
});
