import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { Route as HomeRoute } from "@/routes/index";
import { images } from "@/lib/images";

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

describe("Homepage Hero Banner recreation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the Reference Image 1 left copy, CTAs, quote cards, and hero-burger.png without pending placeholder", () => {
    const Home = HomeRoute.options.component;
    if (!Home) throw new Error("Home component missing");

    render(<Home />);

    expect(screen.getByText("Fresh Cloud Kitchen • Made to Order")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Order YourFavorites.");
    expect(
      screen.getByText(
        /Big cravings deserve big flavours. Freshly prepared, full of flavour, and made to turn every bite into a happy moment./i,
      ),
    ).toBeInTheDocument();

    const orderNow = screen.getByRole("link", { name: /order now/i });
    expect(orderNow).toHaveAttribute("href", "/menu");
    const bestSellers = screen.getByRole("link", { name: /see best sellers/i });
    expect(bestSellers).toHaveAttribute("href", "#best-sellers");

    expect(screen.getByText("Freshly Made, Always Delicious.")).toBeInTheDocument();
    expect(screen.getByText("Burgers That Hit Different.")).toBeInTheDocument();
    expect(screen.queryByText(/Signature Burger Visual Pending/i)).not.toBeInTheDocument();

    const burgerImg = screen.getByRole("img", {
      name: /House of Munch floating signature burger/i,
    });
    expect(burgerImg).toHaveAttribute("src", images.heroBurger);
    expect(burgerImg).toHaveAttribute("src", "/images/hero/hero-burger.png");
    expect(burgerImg.className).toContain("object-contain");
  });
});
