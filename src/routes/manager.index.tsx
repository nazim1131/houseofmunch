import { createFileRoute, redirect } from "@tanstack/react-router";

/** /manager opens the dashboard. */
export const Route = createFileRoute("/manager/")({
  beforeLoad: () => {
    throw redirect({ to: "/manager/dashboard" });
  },
});
