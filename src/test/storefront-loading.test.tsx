import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { menuService } from "@/services/menu-service";
import { menuActions } from "@/stores/menu-store";
import { cartActions, cartStore } from "@/stores/cart-store";
import { SafeImage } from "@/components/common/SafeImage";
import { Route as HomeRoute } from "@/routes/index";
import { Route as MenuRoute } from "@/routes/menu";
import { Route as CartRoute } from "@/routes/cart";
import { Route as CheckoutRoute } from "@/routes/checkout";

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

describe("storefront loading, error recovery, SafeImage, and availability revalidation", () => {
  beforeEach(() => {
    menuActions.reset();
    cartActions.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    menuActions.reset();
    cartActions.clear();
  });

  it("recovers cleanly on Menu load error via Retry and renders empty state when catalog is empty", async () => {
    const MenuComponent = MenuRoute.options.component;
    expect(MenuComponent).toBeDefined();
    if (!MenuComponent) return;

    const listProductsSpy = vi
      .spyOn(menuService, "listProducts")
      .mockRejectedValueOnce(new Error("Catalog service offline"))
      .mockResolvedValueOnce([]);

    render(<MenuComponent />);

    const menuAlert = await screen.findByRole("alert");
    expect(menuAlert).toHaveTextContent(/catalog service offline/i);
    expect(menuAlert).toHaveClass("border-error/30");

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(listProductsSpy).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText(/no menu items available/i)).toBeInTheDocument();
  });

  it("handles Home catalog loading failure and retries without duplicate race errors", async () => {
    const HomeComponent = HomeRoute.options.component;
    expect(HomeComponent).toBeDefined();
    if (!HomeComponent) return;

    vi.spyOn(menuService, "listCategories").mockRejectedValueOnce(
      new Error("Categories fetch failed"),
    );

    render(<HomeComponent />);

    const alerts = await screen.findAllByRole("alert");
    expect(alerts[0]).toHaveTextContent(/categories fetch failed/i);
    expect(alerts[0]).toHaveClass("border-error/30");

    const retryButtons = screen.getAllByRole("button", { name: /retry/i });
    expect(retryButtons[0]).toBeDefined();
    if (retryButtons[0]) {
      fireEvent.click(retryButtons[0]);
    }

    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
    expect(screen.getAllByText(/double smash melt/i).length).toBeGreaterThan(0);
  });

  it("renders SafeImage fallback cleanly when src is missing or fails to load", () => {
    const { rerender } = render(<SafeImage src="" alt="Empty dish" fallbackLabel="Empty dish" />);
    expect(screen.getByRole("img", { name: "Empty dish" })).toBeInTheDocument();

    rerender(
      <SafeImage
        src="https://example.invalid/missing.jpg"
        alt="Broken dish"
        fallbackLabel="Broken dish"
      />,
    );
    const img = screen.getByAltText("Broken dish");
    fireEvent.error(img);
    expect(screen.getByRole("img", { name: "Broken dish" })).toBeInTheDocument();
    expect(screen.queryByAltText("Broken dish")).toBeNull();
  });

  it("shows unavailable items in Cart and Checkout, blocks submission, and lets customer remove them explicitly", () => {
    cartActions.add("double-smash-melt", [], 1);
    cartActions.add("crispy-peri-fries", [], 1);
    menuActions.setProductAvailability("double-smash-melt", false);

    const CartComponent = CartRoute.options.component;
    const CheckoutComponent = CheckoutRoute.options.component;
    expect(CartComponent).toBeDefined();
    expect(CheckoutComponent).toBeDefined();
    if (!CartComponent || !CheckoutComponent) return;

    const { unmount } = render(<CartComponent />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /some items in your bag are currently unavailable/i,
    );
    expect(
      screen.getByRole("button", { name: /remove unavailable items to checkout/i }),
    ).toBeDisabled();
    // Both items still exist because cart items are never silently deleted
    expect(cartStore.get()).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: /^remove unavailable items$/i }));
    expect(cartStore.get()).toHaveLength(1);
    expect(cartStore.get()[0]?.productId).toBe("crispy-peri-fries");
    unmount();

    // Re-enable, add, then mark category inactive before checkout
    menuActions.setProductAvailability("double-smash-melt", true);
    expect(cartActions.add("double-smash-melt", [], 1).ok).toBe(true);
    menuActions.setCategoryActive("burgers", false);
    render(<CheckoutComponent />);
    expect(screen.getByRole("alert")).toHaveTextContent(/unavailable/i);
    expect(screen.getByRole("button", { name: /remove unavailable items first/i })).toBeDisabled();
  });
});
