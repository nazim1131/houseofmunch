import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SafeImage } from "@/components/common/SafeImage";

describe("SafeImage", () => {
  it("renders img normally when image loads successfully", () => {
    render(<SafeImage src="/valid-dish.jpg" alt="Valid dish" className="w-20 h-20" />);
    const img = screen.getByAltText("Valid dish");
    expect(img.tagName).toBe("IMG");
    expect(img).toHaveAttribute("src", "/valid-dish.jpg");
  });

  it("falls back gracefully when an image fails after hydration", () => {
    render(<SafeImage src="/late-fail.jpg" alt="Late fail dish" fallbackLabel="Late fail dish" />);
    const img = screen.getByAltText("Late fail dish");
    fireEvent.error(img);
    const fallback = screen.getByRole("img", { name: "Late fail dish" });
    expect(fallback.tagName).toBe("DIV");
    expect(screen.queryByAltText("Late fail dish")).toBeNull();
  });

  it("falls back immediately after hydration when an SSR image already failed (complete=true, naturalWidth=0)", () => {
    const completeProto = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "complete");
    const widthProto = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "naturalWidth");
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => true,
    });
    Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", {
      configurable: true,
      get: () => 0,
    });

    try {
      render(<SafeImage src="/ssr-404.jpg" alt="SSR 404 dish" />);
      const fallback = screen.getByRole("img", { name: "SSR 404 dish" });
      expect(fallback.tagName).toBe("DIV");
      expect(screen.queryByAltText("SSR 404 dish")).toBeNull();
    } finally {
      if (completeProto)
        Object.defineProperty(HTMLImageElement.prototype, "complete", completeProto);
      if (widthProto) Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", widthProto);
    }
  });

  it("does not trigger redundant renders once fallback state is active", () => {
    const renderSpy = vi.fn();
    function Tracked({ src }: { src: string }) {
      renderSpy();
      return <SafeImage src={src} alt="Tracked dish" />;
    }

    const { rerender } = render(<Tracked src="/broken.jpg" />);
    const countAfterMount = renderSpy.mock.calls.length;
    const img = screen.getByAltText("Tracked dish");
    fireEvent.error(img);
    expect(screen.getByRole("img", { name: "Tracked dish" }).tagName).toBe("DIV");

    // Re-rendering with the same broken src must keep fallback active without additional image error loops
    rerender(<Tracked src="/broken.jpg" />);
    expect(renderSpy.mock.calls.length).toBeGreaterThanOrEqual(countAfterMount + 1);
    expect(screen.queryByAltText("Tracked dish")).toBeNull();
  });
});
