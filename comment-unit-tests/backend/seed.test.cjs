/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { existsSync } = require("node:fs");
const path = require("node:path");

function table(name) {
  const rows = new Map();
  return {
    upsert: jest.fn(async ({ where, create, update }) => {
      const key = JSON.stringify(where);
      const previous = rows.get(key);
      const data = previous
        ? { ...previous, ...update }
        : { id: `${name}-${rows.size + 1}`, ...create };
      rows.set(key, data);
      return data;
    }),
    update: jest.fn(async ({ where, data }) => {
      const row = Array.from(rows.values()).find(
        (candidate) => candidate.id === where.id,
      );
      Object.assign(row, data);
      return row;
    }),
    findMany: async () => Array.from(rows.values()),
    count: async () => rows.size,
  };
}

function fakePrisma() {
  const prisma = {
    user: table("user"),
    category: table("category"),
    gearItem: table("gear"),
    rentalOrder: table("order"),
    rentalOrderItem: table("order-item"),
    payment: table("payment"),
    review: table("review"),
    blogPost: table("post"),
    $disconnect: jest.fn(),
  };
  prisma.review.groupBy = jest.fn(async () => {
    const ratings = new Map();
    for (const { gearItemId, rating } of await prisma.review.findMany()) {
      const group = ratings.get(gearItemId) ?? [];
      group.push(rating);
      ratings.set(gearItemId, group);
    }
    return Array.from(ratings, ([gearItemId, values]) => ({
      gearItemId,
      _avg: {
        rating: values.reduce((sum, rating) => sum + rating, 0) / values.length,
      },
      _count: { _all: values.length },
    }));
  });
  return prisma;
}

afterEach(() => {
  jest.useRealTimers();
  jest.dontMock("@prisma/client");
  jest.dontMock("bcryptjs");
});

test("seeds stable keys, exclusive rental dates, Rial amounts, photos, stock and review summaries", async () => {
  jest.useFakeTimers({
    now: new Date("2026-10-08T20:45:00Z"),
    doNotFake: ["setImmediate"],
  });
  jest.spyOn(console, "log").mockImplementation(() => {});
  const prisma = fakePrisma();
  const hash = jest.fn().mockResolvedValue("demo test hash");
  jest.doMock("@prisma/client", () => ({
    ...jest.requireActual("@prisma/client"),
    PrismaClient: jest.fn(() => prisma),
  }));
  jest.doMock("bcryptjs", () => ({ hash }));

  const seed = async () => {
    jest.isolateModules(() => {
      require("../../backend/prisma/seed");
    });
    await new Promise((resolve) => setImmediate(resolve));
  };
  await seed();
  const [firstRun] = console.log.mock.calls;
  await seed();
  expect(console.log.mock.calls).toEqual([firstRun, firstRun]);
  expect(firstRun[0]).toBe("seed complete:");
  expect(prisma.$disconnect).toHaveBeenCalledTimes(2);
  expect(hash).toHaveBeenCalledTimes(2);

  const users = await prisma.user.findMany();
  expect(users.map(({ role }) => role).sort()).toEqual([
    "ADMIN",
    "CUSTOMER",
    "CUSTOMER",
    "PROVIDER",
    "PROVIDER",
  ]);
  expect(new Set(users.map(({ passwordHash }) => passwordHash))).toEqual(
    new Set(["demo test hash"]),
  );

  const listings = await prisma.gearItem.findMany();
  const items = await prisma.rentalOrderItem.findMany();
  const orders = new Map(
    (await prisma.rentalOrder.findMany()).map((order) => [order.id, order]),
  );
  const reviews = await prisma.review.findMany();
  const payments = await prisma.payment.findMany();

  expect(
    listings.find(({ slug }) => slug === "peugeot-206-tip2").images,
  ).toEqual(["/images/gear/peugeot-207.jpg"]);
  expect(
    listings.find(({ slug }) => slug === "mountain-bike-29").images,
  ).toEqual(["/images/gear/scott-road-bike.jpg"]);
  expect(
    [...orders.values()].some(
      ({ startDate }) => startDate.toISOString() === "2026-10-10T00:00:00.000Z",
    ),
  ).toBe(true);
  for (const item of items) {
    const order = orders.get(item.rentalOrderId);
    const days = (order.endDate - order.startDate) / 86_400_000;
    expect(days).toBeGreaterThan(0);
    expect(item.subtotal).toBe(days * item.pricePerDay * item.quantity);
    expect(item.subtotal % 1).toBe(0);
    expect(order.totalAmount).toBe(item.subtotal);
    for (const date of [order.startDate, order.endDate]) {
      expect(date.toISOString()).toMatch(/T00:00:00\.000Z$/);
    }
  }
  for (const payment of payments) {
    expect(payment.amount).toBe(orders.get(payment.rentalOrderId).totalAmount);
    expect(payment.method).toBe("SIMULATED");
  }
  for (const listing of listings) {
    const assigned = items.filter(
      ({ gearItemId }) => gearItemId === listing.id,
    );
    const intervals = assigned
      .map(({ rentalOrderId }) => orders.get(rentalOrderId))
      .sort((a, b) => a.startDate - b.startDate);
    for (let index = 1; index < intervals.length; index += 1) {
      expect(intervals[index - 1].endDate.getTime()).toBeLessThanOrEqual(
        intervals[index].startDate.getTime(),
      );
    }

    const reserved = assigned
      .filter(({ rentalOrderId }) =>
        ["CONFIRMED", "PAID", "PICKED_UP"].includes(
          orders.get(rentalOrderId).status,
        ),
      )
      .reduce((sum, { quantity }) => sum + quantity, 0);
    expect(listing.availableStock).toBe(listing.stock - reserved);
    const ratings = reviews
      .filter(({ gearItemId }) => gearItemId === listing.id)
      .map(({ rating }) => rating);
    expect(listing.reviewCount).toBe(ratings.length);
    const average =
      ratings.reduce((sum, rating) => sum + rating, 0) / (ratings.length || 1);
    expect(listing.avgRating).toBe(Number(average.toFixed(2)));
    for (const image of listing.images) {
      expect(existsSync(path.join(__dirname, "../../public", image))).toBe(
        true,
      );
    }
  }
});
