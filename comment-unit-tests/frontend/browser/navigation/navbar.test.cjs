/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("next/navigation", () => ({
  usePathname: jest.fn(),
  useRouter: jest.fn(),
}));
jest.mock("@/lib/auth-context", () => ({ useAuth: jest.fn() }));

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const { usePathname, useRouter } = require("next/navigation");
const { Navbar } = require("@/components/navbar");
const { ThemeProvider } = require("@/components/theme-provider");
const { useAuth } = require("@/lib/auth-context");
const { act, render } = require("../../../support/render.cjs");

const push = jest.fn();
const logout = jest.fn();
const themeKey = "lensloop_theme";
const mount = () => render(h(ThemeProvider, null, h(Navbar)));
const toggle = () =>
  screen.getByRole("button", { name: "باز و بسته کردن منو" });
const click = (el) =>
  act(async () => {
    fireEvent.click(el);
  });

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
  useAuth.mockReturnValue({ user: null, logout });
  usePathname.mockReturnValue("/gear");
  useRouter.mockReturnValue({ push });
});

test.each([
  ["ورود", "/login"],
  ["شروع کنید", "/register"],
])(
  "shows %s on desktop and in the open mobile menu for guests",
  async (label, path) => {
    await mount();
    expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(
      path,
    );
    expect(screen.queryByRole("link", { name: "پنل کاربری" })).toBeNull();
    expect(screen.queryByRole("link", { name: "وبلاگ" })).toBeNull();
    expect(
      screen
        .getByRole("link", { name: "جستجوی کالا" })
        .classList.contains("text-primary"),
    ).toBe(true);
    await click(toggle());
    expect(
      screen
        .getAllByRole("link", { name: label })
        .map((link) => link.getAttribute("href")),
    ).toEqual([path, path]);
    await click(toggle());
    expect(screen.getAllByRole("link", { name: label })).toHaveLength(1);
  },
);

test.each([
  ["CUSTOMER", "Ava", "ava@example.org", "AV", "وبلاگ", "/blog"],
  ["PROVIDER", undefined, "ben@example.org", "BE", "تماس با ما", "/contact"],
  ["ADMIN", undefined, undefined, "؟", "پنل کاربری", "/dashboard/admin"],
])(
  "offers the %s role links and closes mobile navigation after a link click",
  async (role, name, email, initials, label, path) => {
    useAuth.mockReturnValue({ user: { role, name, email }, logout });
    await mount();
    expect(screen.queryByRole("link", { name: "ورود" })).toBeNull();
    await click(toggle());
    const mobileMenu = within(screen.getAllByRole("navigation")[1]);
    const link = mobileMenu.getByRole("link", { name: label });
    expect(link.getAttribute("href")).toBe(path);
    await act(async () => {
      link.addEventListener("click", (event) => event.preventDefault(), {
        once: true,
      });
      fireEvent.click(link);
    });
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
    await act(async () => {
      fireEvent.keyDown(screen.getByRole("button", { name: initials }), {
        key: "Enter",
      });
    });
    const menu = within(screen.getByRole("menu"));
    expect(
      menu.getByRole("menuitem", { name: "پروفایل" }).getAttribute("href"),
    ).toBe("/dashboard/" + role.toLowerCase() + "/profile");
    await click(menu.getByRole("menuitem", { name: "خروج" }));
    expect(logout).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("/");
  },
);

test.each([
  [null, "dark", "light"],
  ["corrupted", "dark", "light"],
  ["light", "light", "dark"],
  ["dark", "dark", "light"],
])(
  "initializes from saved theme %p and applies the next theme",
  async (saved, initial, changed) => {
    if (saved !== null) localStorage.setItem(themeKey, saved);
    await mount();
    const root = document.documentElement;
    expect(root.classList.contains("dark")).toBe(initial === "dark");
    expect(root.style.colorScheme).toBe(initial);
    await click(screen.getByRole("button", { name: "تغییر تم" }));
    expect(localStorage.getItem(themeKey)).toBe(changed);
    expect(root.classList.contains("dark")).toBe(changed === "dark");
    expect(root.style.colorScheme).toBe(changed);
  },
);
