import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { images } from "@/lib/images";
import { Route as MenuRoute } from "@/routes/menu";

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

describe("Menu Page Hero Section (The Munch Collection)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders The Munch Collection hero with exact copy, three highlights, and /images/hero/display-menu.png", async () => {
    const assetPath = path.resolve(process.cwd(), "public/images/hero/display-menu.png");
    expect(fs.existsSync(assetPath)).toBe(true);
    expect(images.menuHeroDisplay).toBe("/images/hero/display-menu.png");

    const MenuComponent = MenuRoute.options.component;
    expect(MenuComponent).toBeDefined();
    if (!MenuComponent) return;

    render(<MenuComponent />);

    // Badge, Heading, Subtitle
    expect(screen.getByText("Featured Kitchen Drop")).toBeInTheDocument();
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent("The Munch Collection");
    const highlightedWord = screen.getByText("Munch", { selector: "h1 span" });
    expect(highlightedWord).toHaveClass("text-primary-yellow");

    expect(screen.getByText("Every Craving Deserves Something Delicious.")).toBeInTheDocument();

    // Three feature callouts
    const highlights = screen.getByRole("list", { name: "Kitchen highlights" });
    expect(highlights).toHaveTextContent("FreshlyPrepared");
    expect(highlights).toHaveTextContent("QualityIngredients");
    expect(highlights).toHaveTextContent("Deliveredwith Care");

    // Exact display-menu.png asset with object-contain
    const heroImage = screen.getByRole("img", {
      name: /House of Munch Explore Our Menu chalkboard display/i,
    });
    expect(heroImage).toHaveAttribute("src", "/images/hero/display-menu.png");
    expect(heroImage).toHaveClass("object-contain");

    // Existing menu controls & product listings remain intact
    expect(screen.getByLabelText("Search dishes")).toBeInTheDocument();
    expect(screen.getByLabelText(/Veg Only/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Available Dishes/i })).toBeInTheDocument();
    });
  });
});
