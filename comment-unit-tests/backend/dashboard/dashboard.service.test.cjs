/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const {
  DashboardService,
} = require("../../../backend/src/dashboard/dashboard.service");

const row = (date, subtotal) => ({
  subtotal,
  rentalOrder: { createdAt: new Date(date) },
});
const statusGroup = (status, count) => ({ status, _count: { _all: count } });
const roleGroup = (role, count) => ({ role, _count: { _all: count } });

function setup() {
  const prisma = {
    gearItem: {
      count: jest.fn().mockResolvedValue(0),
      aggregate: jest.fn().mockResolvedValue({ _avg: { avgRating: null } }),
    },
    user: { groupBy: jest.fn().mockResolvedValue([]) },
    rentalOrder: {
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
    rentalOrderItem: { findMany: jest.fn().mockResolvedValue([]) },
    payment: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }),
    },
  };
  return { prisma, service: new DashboardService(prisma) };
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-01-20T12:00:00Z") });
});
afterEach(() => jest.useRealTimers());

test.each([
  ["empty data", [], [], null, 0, 0, [0, 0, 0, 0, 0, 0], 0],
  [
    "cross-year totals",
    [
      row("2025-06-01", 800),
      row("2025-12-21T12:00:00Z", 100),
      row("2025-12-21T11:59:59Z", 30),
      row("2026-01-10", 300),
    ],
    [
      row("2025-06-01", 800),
      row("2025-12-01", 20),
      row("2025-12-20", 40),
      row("2026-01-10", 300),
    ],
    4.126,
    1230,
    400,
    [0, 0, 0, 0, 60, 300],
    4.13,
  ],
])(
  "aggregates provider revenue and rating for %s",
  async (
    _,
    allTimeRows,
    chartRows,
    rating,
    totalRevenue,
    revenue30d,
    buckets,
    averageRating,
  ) => {
    const { prisma, service } = setup();
    const providerId = "studio-1";
    prisma.rentalOrderItem.findMany
      .mockResolvedValueOnce(allTimeRows)
      .mockResolvedValueOnce(chartRows);
    prisma.gearItem.aggregate.mockResolvedValueOnce({
      _avg: { avgRating: rating },
    });
    const result = await service.forProvider(providerId);
    expect(result).toMatchObject({
      totalRevenue,
      revenue30d,
      averageRating,
      avgRating: averageRating,
    });
    expect(result.revenueByMonth.map(({ revenue }) => revenue)).toEqual(
      buckets,
    );
    expect(result.monthlyRevenue).toEqual(result.revenueByMonth);
    expect(prisma.rentalOrderItem.findMany).toHaveBeenCalledTimes(2);
    expect(prisma.rentalOrderItem.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: {
          gearItem: { providerId },
          rentalOrder: {
            status: { in: ["PAID", "PICKED_UP", "RETURNED"] },
            createdAt: { gte: new Date("2025-08-01T00:00:00Z") },
          },
        },
      }),
    );
  },
);

test.each([
  ["with equipment", [{ gearItem: { name: "Flash" } }], "Flash"],
  ["with no items", [], ""],
])(
  "serializes the provider order %s to date-only fields",
  async (_, items, gearTitle) => {
    const { prisma, service } = setup();
    prisma.rentalOrder.findMany.mockResolvedValueOnce([
      {
        id: "one",
        startDate: new Date("2026-09-01T10:00:00Z"),
        endDate: new Date("2026-09-03T15:00:00Z"),
        customer: { name: "Nila" },
        items,
        status: "PLACED",
        totalAmount: 1000,
      },
    ]);
    const result = await service.forProvider("studio-2");
    expect(result.recentOrders).toEqual([
      {
        id: "one",
        gearTitle,
        customerName: "Nila",
        startDate: "2026-09-01",
        endDate: "2026-09-03",
        status: "PLACED",
        totalAmount: 1000,
      },
    ]);
  },
);

test.each([
  ["no data", [], [], null, [0, 0, 0, 0]],
  [
    "all roles and two statuses",
    [roleGroup("CUSTOMER", 4), roleGroup("PROVIDER", 2), roleGroup("ADMIN", 1)],
    [statusGroup("PAID", 3), statusGroup("RETURNED", 2)],
    9500,
    [7, 4, 2, 9500],
  ],
  [
    "providers only",
    [roleGroup("PROVIDER", 2)],
    [statusGroup("PLACED", 2)],
    1200,
    [2, 0, 2, 1200],
  ],
])(
  "summarizes admin groups for %s",
  async (
    _,
    roles,
    statuses,
    amount,
    [totalUsers, totalCustomers, totalProviders, totalRevenue],
  ) => {
    const { prisma, service } = setup();
    prisma.user.groupBy.mockResolvedValueOnce(roles);
    prisma.rentalOrder.groupBy.mockResolvedValueOnce(statuses);
    prisma.payment.aggregate.mockResolvedValueOnce({ _sum: { amount } });
    expect(await service.forAdmin()).toMatchObject({
      totalUsers,
      totalCustomers,
      totalProviders,
      totalRevenue,
      ordersByStatus: statuses.map(({ status, _count }) => ({
        status,
        count: _count._all,
      })),
    });
    expect(prisma.payment.aggregate).toHaveBeenCalledWith({
      where: { status: "COMPLETED" },
      _sum: { amount: true },
    });
  },
);

test.each(["forAdmin", "forProvider"])(
  "propagates a database failure for %s",
  async (method) => {
    const { prisma, service } = setup();
    const failure = new Error("Database unavailable");
    prisma.gearItem.count.mockRejectedValueOnce(failure);
    await expect(service[method]("studio-2")).rejects.toBe(failure);
  },
);
