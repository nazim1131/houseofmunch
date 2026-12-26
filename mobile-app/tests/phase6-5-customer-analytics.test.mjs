import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, "..");

function readMobileFile(relativePath) {
  return fs.readFileSync(path.join(mobileRoot, relativePath), "utf8");
}

describe("Phase 6.5 — Customer Analytics & Business Insights", () => {
  it("builds isolated query keys and calls backend customer analytics & insights endpoints", () => {
    const apiSource = readMobileFile("src/services/dashboard-api.ts");
    assert.match(apiSource, /customerAnalytics:/);
    assert.match(apiSource, /customerInsights:/);
    assert.match(apiSource, /\/admin\/analytics\/customers/);
    assert.match(apiSource, /\/admin\/analytics\/customers\/insights/);
  });

  it("handles zero previous-period growth safely without fabricating percentages", () => {
    const screenSource = readMobileFile("app/customer-insights.tsx");
    assert.match(screenSource, /N\/A \(Prev: 0\)/);
    assert.match(screenSource, /N\/A \(< 2 repeat orders\)/);
    assert.match(screenSource, /Asia\/Kolkata/);
    assert.match(screenSource, /computeReportDateRange/);
  });

  it("displays privacy-conscious customer insights without exposing sensitive PII or credentials", () => {
    const screenSource = readMobileFile("app/customer-insights.tsx");
    assert.equal(screenSource.includes("password"), false);
    assert.equal(screenSource.includes("refreshToken"), false);
    assert.equal(screenSource.includes("deliveryAddress"), false);
    assert.match(screenSource, /sortBy === opt\.key/);
    assert.match(screenSource, /Page \{page\} of \{totalPages\}/);
  });

  it("wires Customer Insights into navigation cleanly", () => {
    const layoutSource = readMobileFile("app/_layout.tsx");
    assert.match(layoutSource, /name="customer-insights"/);

    const dashboardSource = readMobileFile("app/(tabs)/dashboard.tsx");
    assert.match(dashboardSource, /router\.push\("\/customer-insights"\)/);

    const settingsSource = readMobileFile("app/(tabs)/settings.tsx");
    assert.match(settingsSource, /router\.push\("\/customer-insights"\)/);
  });
});
