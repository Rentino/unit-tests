/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
  usePathname: jest.fn(),
}));
jest.mock("@/lib/auth-context", () => ({ useAuth: jest.fn() }));
const { createElement: h } = require("react");
const { screen } = require("@testing-library/dom");
const DashboardLayout = require("../../../../src/app/dashboard/layout").default;
const { render } = require("../../../support/render.cjs");
const { useRouter, usePathname } = require("next/navigation");
const { useAuth } = require("@/lib/auth-context");

const replace = jest.fn();
const mount = () =>
  render(h(DashboardLayout, null, h("main", null, "Private page")));

beforeEach(() => {
  jest.resetAllMocks();
  useRouter.mockReturnValue({ replace });
  usePathname.mockReturnValue("/dashboard/customer");
});

test.each([null, { role: "CUSTOMER" }])(
  "waits for auth to settle before showing or redirecting %#",
  async (user) => {
    useAuth.mockReturnValue({ user, loading: true });
    await mount();
    expect(screen.getByText("در حال بارگذاری…")).toBeTruthy();
    expect(screen.queryByRole("main")).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  },
);

test.each([
  "/dashboard/customer",
  "/dashboard/provider/gear",
  "/dashboard/admin/users",
])("visiting %s as a guest preserves the return path", async (path) => {
  usePathname.mockReturnValue(path);
  useAuth.mockReturnValue({ user: null, loading: false });
  await mount();
  expect(screen.queryByRole("main")).toBeNull();
  expect(replace).toHaveBeenCalledWith(
    "/login?next=" + encodeURIComponent(path),
  );
});

test.each([
  ["/dashboard/customer/orders", "CUSTOMER"],
  ["/dashboard/provider/gear", "PROVIDER"],
  ["/dashboard/admin/users", "ADMIN"],
  ["/dashboard", "CUSTOMER"],
])("shows %s when allowed for %s", async (path, role) => {
  usePathname.mockReturnValue(path);
  useAuth.mockReturnValue({ user: { role }, loading: false });
  await mount();
  expect(screen.getByRole("main").textContent).toBe("Private page");
  expect(replace).not.toHaveBeenCalled();
});

test.each([
  ["/dashboard/customer/orders", "PROVIDER", "/dashboard/provider"],
  ["/dashboard/provider/gear", "ADMIN", "/dashboard/admin"],
  ["/dashboard/admin/users", "CUSTOMER", "/dashboard/customer"],
])(
  "routes visitors from %s to their own dashboard when role is %s",
  async (path, role, target) => {
    usePathname.mockReturnValue(path);
    useAuth.mockReturnValue({ user: { role }, loading: false });
    await mount();
    expect(replace).toHaveBeenCalledWith(target);
  },
);
