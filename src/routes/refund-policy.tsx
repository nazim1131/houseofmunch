import { createFileRoute } from "@tanstack/react-router";
import { siteContentService } from "@/services/site-content-service";
import { PolicyPage } from "@/components/storefront/PolicyPage";
export const Route = createFileRoute("/refund-policy")({
  head: () => siteContentService.head("refundPolicy"),
  component: Page,
});
function Page() {
  return <PolicyPage policyKey="refund" />;
}
