/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("next/navigation", () => ({
  usePathname: jest.fn(),
  useRouter: jest.fn(),
}));
jest.mock("@/lib/auth-context", () => ({ useAuth: jest.fn() }));

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const { usePathname, useRouter } = require("next/navigation");
const { House } = require("lucide-react");
const { DashboardShell } = require("@/components/dashboard/dashboard-shell");
const { ThemeProvider } = require("@/components/theme-provider");
const { useAuth } = require("@/lib/auth-context");
const { act, render } = require("../../../support/render.cjs");

const push = jest.fn();
const logout = jest.fn();
const navItems = [
  { href: "/dashboard/customer/orders", label: "Orders", icon: House },
  {
    href: "/dashboard/customer/profile",
    label: "Profile settings",
    icon: House,
  },
];
const mount = () =>
  render(
    h(
      ThemeProvider,
      null,
      h(
        DashboardShell,
        { navItems, roleLabel: "Customer account" },
        "Dashboard content",
      ),
    ),
  );

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
  useAuth.mockReturnValue({ user: null, logout });
  usePathname.mockReturnValue("/dashboard/customer");
  useRouter.mockReturnValue({ push });
});

test.each([
  ["/dashboard/customer/orders", true, false, false],
  ["/dashboard/customer/orders/history", true, false, false],
  ["/dashboard/customer/orders-archive", false, false, false],
  ["/", false, true, false],
  ["/gear/speaker", false, false, true],
])(
  "highlights the matching sidebar and public links on %s",
  async (url, orders, home, gear) => {
    usePathname.mockReturnValue(url);
    await mount();
    expect(screen.getByRole("main").textContent).toBe("Dashboard content");
    expect(screen.getByText("Customer account")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Orders" })
        .classList.contains("text-primary"),
    ).toBe(orders);
    expect(
      screen
        .getByRole("link", { name: "Profile settings" })
        .classList.contains("text-primary"),
    ).toBe(false);
    for (const link of screen.getAllByRole("link", { name: "خانه" })) {
      expect(link.classList.contains("text-primary")).toBe(home);
    }
    for (const link of screen.getAllByRole("link", { name: "جستجوی کالا" })) {
      expect(link.classList.contains("text-primary")).toBe(gear);
    }
  },
);

test.each([
  [
    "provider",
    { name: "Nila", email: "nila@example.org", role: "PROVIDER" },
    "/dashboard/provider",
    "/dashboard/provider/profile",
  ],
  [
    "admin",
    { name: "Arman", email: "arman@example.org", role: "ADMIN" },
    "/dashboard/admin",
    "/dashboard/admin/profile",
  ],
  ["guest", null, "/login", "/login"],
])(
  "opens the %s account menu from the keyboard",
  async (_, user, dashboard, profile) => {
    useAuth.mockReturnValue({ user, logout });
    await mount();
    const trigger = screen.getByRole("button", {
      name: user?.name.slice(0, 2).toUpperCase() ?? "؟",
    });
    await act(async () => {
      fireEvent.keyDown(trigger, { key: "Enter" });
    });
    const menu = within(screen.getByRole("menu"));
    expect(menu.getByText(user?.name ?? "کاربر")).toBeTruthy();
    if (user) expect(menu.getByText(user.email)).toBeTruthy();
    expect(
      menu.getByRole("menuitem", { name: "پنل کاربری" }).getAttribute("href"),
    ).toBe(dashboard);
    expect(
      menu.getByRole("menuitem", { name: "پروفایل" }).getAttribute("href"),
    ).toBe(profile);
  },
);

test.each([
  ["sidebar", () => screen.getByRole("button", { name: "خروج" })],
  [
    "account menu",
    async () => {
      await act(async () => {
        fireEvent.keyDown(screen.getByRole("button", { name: "؟" }), {
          key: "Enter",
        });
      });
      return screen.getByRole("menuitem", { name: "خروج" });
    },
  ],
])(
  "waits for sign-out before navigating from the %s",
  async (_, logoutControl) => {
    let finish;
    logout.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await mount();
    const control = await logoutControl();
    await act(async () => {
      fireEvent.click(control);
    });
    expect(logout).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    await act(async () => {
      finish();
    });
    expect(push).toHaveBeenCalledWith("/");
  },
);
