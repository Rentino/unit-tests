/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const {
  ReviewsService,
} = require("../../../backend/src/reviews/reviews.service");
const {
  customer,
  gear,
  timestamp,
  mockTransactions,
} = require("../../support/backend-fixtures.cjs");

const sample = {
  id: "review-1",
  gearItemId: gear.id,
  customerId: customer.id,
  rating: 5,
  comment: "Helpful",
  createdAt: timestamp,
};

function setup() {
  const prisma = mockTransactions({
    gearItem: {
      findUnique: jest.fn().mockResolvedValue({ id: gear.id }),
      update: jest.fn(),
    },
    rentalOrderItem: {
      findFirst: jest.fn().mockResolvedValue({ id: "rental-1" }),
    },
    review: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(async ({ data }) => ({ ...sample, ...data, customer })),
      aggregate: jest
        .fn()
        .mockResolvedValue({ _avg: { rating: 4.25 }, _count: { _all: 4 } }),
      count: jest.fn().mockResolvedValue(3),
      findMany: jest.fn().mockResolvedValue([sample]),
    },
  });
  return { service: new ReviewsService(prisma), prisma };
}

test.each([
  ["missing gear ID", {}, null, 400, "شناسه کالا نامعتبر است"],
  [
    "unknown gear",
    { gearId: gear.id },
    ["gearItem", "findUnique", null],
    404,
    "کالا یافت نشد",
  ],
  [
    "no eligible rental",
    { gearItemId: gear.id },
    ["rentalOrderItem", "findFirst", null],
    403,
    "برای ثبت نظر باید ابتدا این کالا را اجاره کرده باشید",
  ],
  [
    "duplicate review",
    { gearItemId: gear.id },
    ["review", "findUnique", { id: "prior" }],
    409,
    "شما قبلاً برای این کالا نظر ثبت کرده‌اید",
  ],
])(
  "rejects %s before persisting a review",
  async (_, ids, override, status, message) => {
    const { service, prisma } = setup();
    if (override)
      prisma[override[0]][override[1]].mockResolvedValue(override[2]);
    await expect(
      service.create(customer.id, { rating: 4, comment: "Sample", ...ids }),
    ).rejects.toMatchObject({ status, message });
    expect(prisma.review.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  },
);

test.each([
  [{ gearItemId: gear.id }, 5, "Excellent"],
  [{ gearId: gear.id }, 3, "Average"],
  [{ gearItemId: gear.id, gearId: "legacy-other" }, 1, "Poor"],
])(
  "creates an eligible review from the supplied ID shape %#",
  async (ids, rating, comment) => {
    const { service, prisma } = setup();
    await expect(
      service.create(customer.id, { ...ids, rating, comment }),
    ).resolves.toMatchObject({
      gearId: gear.id,
      customerId: customer.id,
      rating,
      comment,
      customer: { name: customer.name, avatarUrl: null },
    });
    expect(prisma.rentalOrderItem.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          gearItemId: gear.id,
          rentalOrder: {
            customerId: customer.id,
            status: { not: "CANCELLED" },
          },
        },
      }),
    );
    expect(prisma.review.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { gearItemId: gear.id, customerId: customer.id, rating, comment },
      }),
    );
    expect(prisma.gearItem.update).toHaveBeenCalledWith({
      where: { id: gear.id },
      data: { avgRating: 4.25, reviewCount: 4 },
    });
    expect(prisma.review.create.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.gearItem.update.mock.invocationCallOrder[0],
    );
  },
);

test.each(["findByGear", "listAll"])(
  "%s applies pagination and exposes only public review data",
  async (method) => {
    const { service, prisma } = setup();
    const args = method === "findByGear" ? [gear.id, 2, 2] : [2, 2];
    const result = await service[method](...args);
    expect(result).toMatchObject({
      data: [
        { id: sample.id, gearId: gear.id, createdAt: timestamp.toISOString() },
      ],
      meta: { page: 2, limit: 2, total: 3, totalPages: 2 },
    });
    const [{ where, skip, take }] = prisma.review.findMany.mock.calls[0];
    expect(where).toEqual(
      method === "findByGear" ? { gearItemId: gear.id } : undefined,
    );
    expect([skip, take]).toEqual([2, 2]);
  },
);
