import { createFileRoute } from "@tanstack/react-router";
import { siteContentService } from "@/services/site-content-service";
import { PolicyPage } from "@/components/storefront/PolicyPage";
export const Route = createFileRoute("/terms")({
  head: () => siteContentService.head("terms"),
  component: Page,
});
function Page() {
  return <PolicyPage policyKey="terms" />;
}
