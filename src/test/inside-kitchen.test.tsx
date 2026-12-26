import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Route as HomeRoute } from "@/routes/index";
import { images } from "@/lib/images";
import { siteContent } from "@/mocks/site-content";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    Link: ({
      children,
      to,
      ...rest
    }: {
      children: React.ReactNode;
      to: string;
      [key: string]: unknown;
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

describe("Inside House of Munch section redesign", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders takeway.png, From Our Kitchen To Your Doorstep copy, and three feature highlights without legacy copy", () => {
    const Home = HomeRoute.options.component;
    if (!Home) throw new Error("Home component missing");

    render(<Home />);

    const img = screen.getByRole("img", { name: siteContent.home.about.imageAlt });
    expect(img).toHaveAttribute("src", "/images/branding/takeway.png");
    expect(img).toHaveAttribute("src", images.brandingTakeaway);

    expect(screen.getByText("Inside House of Munch")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /From Our Kitchen\s*To Your Doorstep/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /We're a dedicated cloud kitchen focused on one thing — serving you delicious food, made with care, packed fresh, and delivered fast to your doorstep\./i,
      ),
    ).toBeInTheDocument();

    expect(screen.getByText("Quick Turnaround")).toBeInTheDocument();
    expect(screen.getByText("Quality Ingredients")).toBeInTheDocument();
    expect(screen.getByText("Secure & Fresh Packing")).toBeInTheDocument();

    expect(screen.queryByText(/Built for Delivery\. Never Compromised\./i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Average kitchen prep/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Freshly cooked to order/i)).not.toBeInTheDocument();
  });
});
