import { createFileRoute } from "@tanstack/react-router";
import { siteContentService } from "@/services/site-content-service";
import { PolicyPage } from "@/components/storefront/PolicyPage";
export const Route = createFileRoute("/privacy-policy")({
  head: () => siteContentService.head("privacyPolicy"),
  component: Page,
});
function Page() {
  return <PolicyPage policyKey="privacy" />;
}
