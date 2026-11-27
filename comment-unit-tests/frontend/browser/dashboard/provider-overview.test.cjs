/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({ api: { get: jest.fn() } }));
jest.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => children,
  BarChart: ({ data }) =>
    require("react").createElement("output", null, JSON.stringify(data)),
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  Bar: () => null,
}));

const { createElement: h } = require("react");
const { screen } = require("@testing-library/dom");
const ProviderOverview = require("@/app/dashboard/provider/page").default;
const { api } = require("@/lib/api");
const { rentalOrders, gearItems } = require("@/lib/content");
const { formatNumber, formatToman } = require("@/lib/format");
const { render, act } = require("../../../support/render.cjs");

const stat = (label) => screen.getByText(label).nextElementSibling.textContent;
const chart = [
  { month: "May", revenue: 300000 },
  { month: "June", revenue: 500000 },
];
const orders = Array.from({ length: 5 }, (_, index) => ({
  id: "incoming-" + index,
  gearTitle: "Incoming " + index,
  customerName: "Studio " + index,
  startDate: "2026-07-01",
  endDate: "2026-07-05",
  status: "PLACED",
}));
const primary = {
  gearListed: 4,
  avgRating: 5,
  revenueByMonth: chart,
  recentOrders: orders,
};
const alternate = {
  totalGear: 4,
  averageRating: 5,
  monthlyRevenue: chart,
  orders,
};

beforeEach(() => jest.resetAllMocks());

test.each([
  ["primary fields", primary],
  ["alternate fields", alternate],
  [
    "primary fields when both are present",
    { ...alternate, totalGear: 20, orders: [], ...primary },
  ],
])(
  "renders the summary, chart and four most recent rows from %s",
  async (_, data) => {
    api.get.mockResolvedValueOnce({
      data: {
        ...data,
        activeRentals: 2,
        pendingOrders: 3,
        totalRevenue: 800000,
      },
    });
    await render(h(ProviderOverview));
    expect(api.get).toHaveBeenCalledWith("/provider/dashboard");
    expect(stat("کالاهای ثبت‌شده")).toBe(formatNumber(4));
    expect(stat("اجاره‌های فعال")).toBe(formatNumber(2));
    expect(stat("درخواست‌های در انتظار")).toBe(formatNumber(3));
    expect(stat("درآمد کل")).toBe(formatToman(800000));
    expect(stat("میانگین امتیاز")).toBe(formatNumber(5));
    expect(JSON.parse(screen.getByRole("status").textContent)).toEqual(chart);
    expect(screen.getByText("Incoming 3")).toBeTruthy();
    expect(screen.queryByText("Incoming 4")).toBeNull();
    expect(
      screen.getByRole("link", { name: "مشاهده همه" }).getAttribute("href"),
    ).toBe("/dashboard/provider/orders");
  },
);

test.each([{}, { gearListed: 0, revenueByMonth: [], recentOrders: [] }])(
  "renders an empty dashboard after loading %#",
  async (data) => {
    let finish;
    api.get.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await render(h(ProviderOverview));
    expect(screen.getByRole("heading", { name: "نمای کلی" })).toBeTruthy();
    expect(screen.queryByText("کالاهای ثبت‌شده")).toBeNull();
    await act(async () => {
      finish({ data });
    });
    expect(stat("کالاهای ثبت‌شده")).toBe(formatNumber(0));
    expect(
      screen.getByText("هنوز داده‌ای از درآمد ثبت نشده است."),
    ).toBeTruthy();
    expect(screen.getByText("هنوز سفارشی ثبت نشده است.")).toBeTruthy();
  },
);

test.each([
  ["missing data", () => api.get.mockResolvedValueOnce({})],
  ["null data", () => api.get.mockResolvedValueOnce({ data: null })],
  [
    "request failure",
    () => api.get.mockRejectedValueOnce(new Error("Offline")),
  ],
])("shows the demo dashboard after %s", async (_, respond) => {
  respond();
  await render(h(ProviderOverview));
  expect(stat("کالاهای ثبت‌شده")).toBe(formatNumber(gearItems.length));
  expect(screen.getByText(rentalOrders[0].gearTitle)).toBeTruthy();
  expect(JSON.parse(screen.getByRole("status").textContent)).toHaveLength(6);
});
