/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const { act, render } = require("../../support/render.cjs");

jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), patch: jest.fn() },
}));
jest.mock("@/components/ui/select", () =>
  require("../../support/native-select.cjs"),
);
jest.mock("recharts", () => {
  const childrenOnly = ({ children }) => children ?? null;
  const empty = () => null;
  return {
    ResponsiveContainer: childrenOnly,
    PieChart: childrenOnly,
    Pie: childrenOnly,
    BarChart: childrenOnly,
    Bar: empty,
    CartesianGrid: empty,
    Tooltip: empty,
    XAxis: empty,
    YAxis: empty,
    Cell: ({ fill }) =>
      h("span", { "data-testid": "chart-cell", "data-fill": fill }),
    Legend: ({ wrapperStyle }) =>
      h("div", { "data-testid": "chart-legend", style: wrapperStyle }),
  };
});

const AdminOverview = require("../../../src/app/dashboard/admin/page").default;
const AdminBlog = require("../../../src/app/dashboard/admin/blog/page").default;
const AdminGear = require("../../../src/app/dashboard/admin/gear/page").default;
const AdminRentals =
  require("../../../src/app/dashboard/admin/rentals/page").default;
const AdminUsers =
  require("../../../src/app/dashboard/admin/users/page").default;
const CustomerOverview =
  require("../../../src/app/dashboard/customer/page").default;
const CustomerOrders =
  require("../../../src/app/dashboard/customer/orders/page").default;
const ProviderOverview =
  require("../../../src/app/dashboard/provider/page").default;
const { api } = require("../../../src/lib/api");
const {
  paymentHistory,
  platformUsers,
  rentalOrders,
} = require("../../../src/lib/content");
const { formatNumber, formatToman } = require("../../../src/lib/format");

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

function expectStat(label, value) {
  expect(screen.getByText(label).nextElementSibling.textContent).toBe(value);
}

test("uses dashboard data from the response envelope and applies RTL and semantic colors to the chart", async () => {
  api.get.mockResolvedValue({
    success: true,
    data: {
      totalUsers: 24,
      totalRevenue: 2_500_000,
      ordersByStatus: [{ status: "PAID", count: 2 }],
    },
  });
  await render(h(AdminOverview));
  expect(api.get).toHaveBeenCalledWith("/admin/dashboard");
  expectStat("کل کاربران", "۲۴");
  expectStat("کل درآمد", formatToman(2_500_000));
  expect(screen.getByTestId("chart-legend").style.direction).toBe("rtl");
  expect(screen.getByTestId("chart-cell").dataset.fill).toBe("var(--primary)");
});

test("derives dashboard totals from demo orders and demo users when the API fails", async () => {
  api.get.mockRejectedValue(new Error("Offline"));
  await render(h(AdminOverview));
  expectStat("کل کاربران", formatNumber(platformUsers.length));
  expectStat("کل اجاره‌ها", formatNumber(rentalOrders.length));
});

test.each([
  ["provider overview", ProviderOverview, rentalOrders[0].gearTitle],
  ["customer overview rentals", CustomerOverview, rentalOrders[0].gearTitle],
  [
    "customer overview payments",
    CustomerOverview,
    paymentHistory[0].transactionId,
  ],
  ["customer orders", CustomerOrders, rentalOrders[0].gearTitle],
  ["admin rentals", AdminRentals, rentalOrders[0].gearTitle],
  ["admin users", AdminUsers, platformUsers[0].name],
])(
  "renders fixture values in the %s when the API is offline",
  async (_, Page, expected) => {
    api.get.mockRejectedValue(new Error("Offline"));
    await render(h(Page));
    expect(screen.getAllByText(expected).length).toBeGreaterThan(0);
  },
);

test("handles the admin blog's pending response and empty posts array", async () => {
  let resolve;
  api.get.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  await render(h(AdminBlog));
  expect(screen.getByRole("heading", { name: "نوشته‌های وبلاگ" })).toBeTruthy();
  expect(screen.queryByText("هنوز نوشته‌ای وجود ندارد")).toBeNull();
  await act(async () => resolve({ success: true, data: [] }));
  expect(screen.getByText("هنوز نوشته‌ای وجود ندارد")).toBeTruthy();
});

test("toggles listing visibility and fetches the next admin gear page", async () => {
  const gear = {
    id: "gear-1",
    name: "First Page Gear",
    isActive: true,
    pricePerDay: 2_500_000,
    stock: 3,
    availableStock: 2,
  };
  api.get
    .mockResolvedValueOnce({
      data: [gear],
      meta: { page: 1, limit: 10, total: 11, totalPages: 2 },
    })
    .mockResolvedValueOnce({
      data: [{ ...gear, id: "gear-11", name: "Second Page Gear" }],
      meta: { page: 2, limit: 10, total: 11, totalPages: 2 },
    });
  await render(h(AdminGear));
  expect(screen.getByText("قابل نمایش")).toBeTruthy();
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "پنهان" })),
  );
  expect(api.patch).toHaveBeenCalledWith("/admin/gear/gear-1", {
    isActive: false,
  });
  expect(screen.getByRole("button", { name: "نمایش" })).toBeTruthy();
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "بعدی" })),
  );
  expect(api.get.mock.calls.map(([path]) => path)).toEqual([
    "/admin/gear?page=1&limit=10",
    "/admin/gear?page=2&limit=10",
  ]);
  expect(screen.getByText("Second Page Gear")).toBeTruthy();
  expect(screen.queryByText("First Page Gear")).toBeNull();
});
