import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { BrandLogo, OFFICIAL_LOGO_PATH } from "@/components/common/BrandLogo";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { AdminShell } from "@/components/layout/AdminShell";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { Route as HomeRoute } from "@/routes/index";
import { Route as LoginRoute } from "@/routes/login";
import { Route as RegisterRoute } from "@/routes/register";
import { Route as OtpRoute } from "@/routes/otp-verification";
import { Route as AdminLoginRoute } from "@/routes/admin.login";
import { Route as ManagerLoginRoute } from "@/routes/manager.login";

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

describe("Official House Of Munch brand logo & favicon integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("places unmodified HomLogo.png at /public/images/HomLogo.png with favicon derivatives and no duplicate root logo", () => {
    const publicDir = path.resolve(process.cwd(), "public");
    const canonical = path.join(publicDir, "images", "HomLogo.png");
    const duplicate = path.join(publicDir, "HomLogo.png");

    expect(fs.existsSync(canonical)).toBe(true);
    expect(fs.existsSync(duplicate)).toBe(false);

    const png = fs.readFileSync(canonical);
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.readUInt32BE(16)).toBe(1254);
    expect(png.readUInt32BE(20)).toBe(1254);
    expect(png[25]).toBe(6);

    for (const rel of [
      "favicon.ico",
      "favicon-16x16.png",
      "favicon-32x32.png",
      "apple-touch-icon.png",
    ]) {
      expect(fs.existsSync(path.join(publicDir, rel))).toBe(true);
    }
  });

  it("renders non-clickable BrandLogo variants with white circular navbar badge, reserved 1:1 dimensions, and object-contain", () => {
    const { container, rerender } = render(<BrandLogo variant="header" surface="red" />);
    const img = screen.getByRole("img", { name: "House Of Munch" });
    expect(img).toHaveAttribute("src", OFFICIAL_LOGO_PATH);
    expect(img).toHaveAttribute("width", "1254");
    expect(img).toHaveAttribute("height", "1254");
    expect(img.className).toContain("object-contain");
    expect(img.className).toContain("w-[82%] h-[82%]");
    expect(container.querySelector("a, button")).toBeNull();
    expect(img.parentElement?.className).toContain("flex items-center justify-center");
    expect(img.parentElement?.className).toContain("rounded-full");
    expect(img.parentElement?.className).toContain("bg-light-surface-lowest");
    expect(img.parentElement?.className).toContain("w-12 h-12 sm:w-[60px] sm:h-[60px]");

    rerender(<BrandLogo variant="auth" surface="light" />);
    expect(screen.getByRole("img", { name: "House Of Munch" })).toHaveAttribute(
      "src",
      "/images/HomLogo.png",
    );
  });

  it("integrates canonical logo across storefront header, footer, home, and auth pages", () => {
    const Home = HomeRoute.options.component!;
    const Login = LoginRoute.options.component!;
    const Register = RegisterRoute.options.component!;
    const Otp = OtpRoute.options.component!;
    const AdminLogin = AdminLoginRoute.options.component!;
    const ManagerLogin = ManagerLoginRoute.options.component!;

    const { unmount } = render(
      <>
        <StorefrontHeader />
        <StorefrontFooter />
      </>,
    );
    expect(screen.getAllByRole("img", { name: "House Of Munch" })).toHaveLength(2);
    unmount();

    for (const Component of [Home, Login, Register, Otp, AdminLogin, ManagerLogin]) {
      const view = render(<Component />);
      const logos = screen.getAllByRole("img", { name: "House Of Munch" });
      expect(logos.length).toBeGreaterThanOrEqual(1);
      for (const logo of logos) {
        expect(logo).toHaveAttribute("src", "/images/HomLogo.png");
      }
      view.unmount();
    }
  });

  it("preserves Owner Admin and Staff Manager identities in AdminShell and ManagerShell", () => {
    const adminView = render(
      <AdminShell active="dashboard">
        <div>Admin Content</div>
      </AdminShell>,
    );
    expect(screen.getAllByRole("img", { name: "House Of Munch" }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Owner Admin").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Staff Manager")).not.toBeInTheDocument();
    adminView.unmount();

    const managerView = render(
      <ManagerShell active="dashboard">
        <div>Manager Content</div>
      </ManagerShell>,
    );
    expect(screen.getAllByRole("img", { name: "House Of Munch" }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Staff Manager").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Owner Admin")).not.toBeInTheDocument();
    managerView.unmount();
  });
});
