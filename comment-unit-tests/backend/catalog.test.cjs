/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
require("reflect-metadata");

const {
  CategoriesService,
} = require("../../backend/src/categories/categories.service");
const { GearService } = require("../../backend/src/gear/gear.service");
const { toGearDto } = require("../../backend/src/gear/gear.serializer");
const {
  toPaymentDto,
} = require("../../backend/src/payments/payment.serializer");
const {
  toRentalOrderDto,
} = require("../../backend/src/rentals/rental.serializer");
const { toReviewDto } = require("../../backend/src/reviews/review.serializer");
const { ReviewsService } = require("../../backend/src/reviews/reviews.service");
const { toGearItem } = require("../../src/lib/gear");
const {
  customer,
  gear,
  order,
  payment,
  timestamp,
  mockTransactions,
} = require("../support/backend-fixtures.cjs");

test("serializes gear for the public frontend without provider email and flattens specifications", () => {
  const dto = toGearDto(gear);
  expect(dto.provider).toEqual({
    id: gear.providerId,
    name: "Provider",
    avatarUrl: null,
  });
  expect(toGearItem(dto)).toMatchObject({
    title: gear.name,
    images: gear.images,
    pricePerDay: 2_500_000,
    availability: "AVAILABLE",
    specs: { megapixels: "20", waterproof: "false", nested: "" },
  });
  expect(toGearItem({ ...dto, availableStock: 0 }).availability).toBe("RENTED");
});

test("includes archived listings and provider email in the admin list", async () => {
  const archived = { ...gear, isActive: false };
  const prisma = mockTransactions({
    gearItem: {
      count: jest.fn().mockResolvedValue(1),
      findMany: jest.fn().mockResolvedValue([archived]),
    },
  });
  const service = new GearService(prisma);
  const query = { page: 1, limit: 10, skip: 0 };
  const admin = await service.findForAdmin(query);
  expect(admin.data).toMatchObject([
    { isActive: false, provider: { email: gear.provider.email } },
  ]);
  expect(prisma.gearItem.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ where: {} }),
  );
  await service.findPublic(query);
  expect(prisma.gearItem.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ where: { isActive: true } }),
  );
});

test.each([
  [7, 4],
  [4, 1],
  [1, 0],
])(
  "adjusts available stock when stock changes to %d",
  async (stock, availableStock) => {
    const prisma = {
      gearItem: {
        findUnique: jest.fn().mockResolvedValue(gear),
        update: jest.fn(async ({ data }) => ({ ...gear, ...data })),
      },
    };
    await expect(
      new GearService(prisma).update(gear.providerId, gear.id, { stock }),
    ).resolves.toMatchObject({ stock, availableStock });
  },
);

test.each([
  [0, true],
  [2, false],
])(
  "preserves listings with %d historical order items",
  async (history, deleted) => {
    const prisma = {
      gearItem: {
        findUnique: jest.fn().mockResolvedValue(gear),
        delete: jest.fn(),
        update: jest.fn(),
      },
      rentalOrderItem: { count: jest.fn().mockResolvedValue(history) },
    };
    await expect(
      new GearService(prisma).remove(gear.providerId, gear.id),
    ).resolves.toEqual({ deleted, archived: !deleted });
    if (deleted) {
      expect(prisma.gearItem.delete).toHaveBeenCalledWith({
        where: { id: gear.id },
      });
    } else {
      expect(prisma.gearItem.update).toHaveBeenCalledWith({
        where: { id: gear.id },
        data: { isActive: false },
      });
      expect(prisma.gearItem.delete).not.toHaveBeenCalled();
    }
  },
);

test("chooses the next unique slug and returns the public category shape", async () => {
  const category = {
    findUnique: jest
      .fn()
      .mockResolvedValueOnce({ id: "taken-1" })
      .mockResolvedValueOnce({ id: "taken-2" })
      .mockResolvedValue(null),
    create: jest.fn(async ({ data }) => ({
      ...data,
      id: "new-category",
      createdAt: timestamp,
    })),
  };
  const created = await new CategoriesService({ category }).create({
    name: "  دوربین  ",
  });
  expect(
    category.findUnique.mock.calls.map(([{ where }]) => where.slug),
  ).toEqual(["دوربین", "دوربین-2", "دوربین-3"]);
  expect(created).toEqual({
    id: "new-category",
    name: "دوربین",
    slug: "دوربین-3",
    icon: null,
    description: null,
    createdAt: timestamp.toISOString(),
  });
});

test("serializes compact order gear using both frontend aliases and date-only boundaries", () => {
  const dto = toRentalOrderDto({ ...order, payment });
  const [item] = dto.items;
  expect(item.gearId).toBe(gear.id);
  expect(item.gear).toEqual(item.gearItem);
  expect(item.gear).toMatchObject({
    name: gear.name,
    title: gear.name,
    images: gear.images,
    image: gear.images[0],
  });
  expect(dto).toMatchObject({
    startDate: "2026-10-10",
    endDate: "2026-10-12",
    gearTitle: gear.name,
  });
  expect(dto.payment).toEqual({
    ...payment,
    createdAt: timestamp.toISOString(),
  });
  expect(
    toPaymentDto({ ...payment, status: "COMPLETED", paidAt: timestamp }).paidAt,
  ).toBe(timestamp.toISOString());
});

test("serializes a review with a frontend gear ID and customer summary", () => {
  const review = toReviewDto({
    id: "review-1",
    gearItemId: gear.id,
    customerId: customer.id,
    customer,
    comment: "Excellent",
    rating: 5,
    createdAt: timestamp,
  });
  expect(review).toEqual({
    id: "review-1",
    gearId: gear.id,
    customerId: customer.id,
    comment: "Excellent",
    rating: 5,
    customer: { name: customer.name, avatarUrl: null },
    createdAt: timestamp.toISOString(),
  });
});

test.each([
  [4.666, 3, 4.67],
  [null, 0, 0],
])(
  "refreshes the cached listing rating from %d and %d reviews",
  async (rating, count, avgRating) => {
    const tx = {
      review: {
        aggregate: jest
          .fn()
          .mockResolvedValue({ _avg: { rating }, _count: { _all: count } }),
      },
      gearItem: { update: jest.fn() },
    };
    await new ReviewsService(tx).refreshGearRating(tx, gear.id);
    expect(tx.review.aggregate).toHaveBeenCalledWith({
      where: { gearItemId: gear.id },
      _avg: { rating: true },
      _count: { _all: true },
    });
    expect(tx.gearItem.update).toHaveBeenCalledWith({
      where: { id: gear.id },
      data: { avgRating, reviewCount: count },
    });
  },
);
