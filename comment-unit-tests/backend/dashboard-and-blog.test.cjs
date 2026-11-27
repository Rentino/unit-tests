/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
require("reflect-metadata");

const { NotFoundException } = require("@nestjs/common");
const { BlogService } = require("../../backend/src/blog/blog.service");
const {
  DashboardService,
} = require("../../backend/src/dashboard/dashboard.service");
const { mockTransactions } = require("../support/backend-fixtures.cjs");

afterEach(() => {
  jest.useRealTimers();
});

test("counts in-flight rentals and groups earned Rial subtotals into six Persian-labeled months", async () => {
  jest.useFakeTimers({ now: new Date("2026-11-20T12:00:00Z") });
  const earned = (subtotal, date) => ({
    subtotal,
    rentalOrder: { createdAt: new Date(date) },
  });
  const rows = [
    earned(11_000, "2026-05-31T12:00:00Z"),
    earned(200, "2026-08-01T12:00:00Z"),
    earned(300, "2026-08-26T12:00:00Z"),
    earned(1_500, "2026-11-10T12:00:00Z"),
  ];
  const prisma = {
    gearItem: {
      count: jest.fn().mockResolvedValue(2),
      aggregate: jest.fn().mockResolvedValue({ _avg: { avgRating: 4.567 } }),
    },
    rentalOrder: {
      count: jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(4),
      findMany: jest.fn().mockResolvedValue([]),
    },
    rentalOrderItem: {
      findMany: jest
        .fn()
        .mockResolvedValueOnce(rows)
        .mockResolvedValueOnce(rows.slice(1)),
    },
  };
  const result = await new DashboardService(prisma).forProvider("provider-1");
  expect(prisma.rentalOrder.count).toHaveBeenLastCalledWith({
    where: {
      status: { in: ["PLACED", "CONFIRMED", "PAID", "PICKED_UP"] },
      items: { some: { gearItem: { providerId: "provider-1" } } },
    },
  });
  expect(prisma.rentalOrderItem.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: {
        gearItem: { providerId: "provider-1" },
        rentalOrder: {
          status: { in: ["PAID", "PICKED_UP", "RETURNED"] },
          createdAt: { gte: new Date("2026-06-01T00:00:00Z") },
        },
      },
    }),
  );
  expect(result).toMatchObject({
    pendingOrders: 1,
    activeRentals: 4,
    totalRevenue: 13_000,
    revenue30d: 1_500,
    averageRating: 4.57,
  });
  expect(result.revenueByMonth).toEqual([
    { month: "خرداد", revenue: 0 },
    { month: "تیر", revenue: 0 },
    { month: "مرداد", revenue: 500 },
    { month: "شهریور", revenue: 0 },
    { month: "مهر", revenue: 0 },
    { month: "آبان", revenue: 1_500 },
  ]);
});

test("limits public posts and slug lookups to published posts while admin lists all", async () => {
  const prisma = mockTransactions({
    blogPost: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
  });
  const blog = new BlogService(prisma);
  const publicPage = await blog.listPublished(2, 3);
  expect(publicPage.data).toEqual([]);
  expect(prisma.blogPost.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { isPublished: true },
      skip: 3,
      take: 3,
    }),
  );
  await expect(blog.findPublishedBySlug("draft")).rejects.toBeInstanceOf(
    NotFoundException,
  );
  expect(prisma.blogPost.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { slug: "draft", isPublished: true },
    }),
  );
  await blog.listAll(1, 10);
  expect(prisma.blogPost.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ where: {} }),
  );
});
