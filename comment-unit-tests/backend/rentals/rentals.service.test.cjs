/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const {
  RentalsService,
} = require("../../../backend/src/rentals/rentals.service");
const {
  customer,
  gear,
  order,
  mockTransactions,
} = require("../../support/backend-fixtures.cjs");

const valid = {
  startDate: "2026-10-10",
  endDate: "2026-10-12",
  items: [{ gearItemId: gear.id }],
};

function setup() {
  const prisma = mockTransactions({
    gearItem: {
      findMany: jest.fn().mockResolvedValue([gear]),
      findUnique: jest.fn().mockResolvedValue({ stock: 5 }),
      update: jest.fn(),
    },
    rentalOrderItem: {
      findMany: jest.fn().mockResolvedValue([]),
      aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 2 } }),
    },
    rentalOrder: {
      count: jest.fn().mockResolvedValue(5),
      create: jest.fn(async ({ data }) => ({
        ...order,
        ...data,
        items: order.items,
      })),
      findFirst: jest.fn().mockResolvedValue(order),
      findMany: jest.fn().mockResolvedValue([order]),
      findUnique: jest.fn().mockResolvedValue(order),
      update: jest.fn(async ({ data }) => ({ ...order, ...data })),
    },
  });
  return { prisma, service: new RentalsService(prisma) };
}

describe("create", () => {
  test.each([
    [
      "an invalid start date",
      { startDate: "bad date" },
      "تاریخ‌های انتخابی معتبر نیستند",
    ],
    [
      "an invalid end date",
      { endDate: "bad date" },
      "تاریخ‌های انتخابی معتبر نیستند",
    ],
    [
      "an earlier return",
      { endDate: "2026-10-09" },
      "تاریخ بازگشت باید بعد از تاریخ تحویل باشد",
    ],
    [
      "an item missing both ID fields",
      { items: [{ quantity: 1 }] },
      "شناسه کالا نامعتبر است",
    ],
    [
      "duplicate current and legacy IDs",
      { items: [{ gearId: gear.id }, { gearItemId: gear.id }] },
      "کالای تکراری در سفارش مجاز نیست",
    ],
  ])(
    "rejects %s before opening a transaction",
    async (_, overrides, message) => {
      const { prisma, service } = setup();
      await expect(
        service.create(customer.id, { ...valid, ...overrides }),
      ).rejects.toMatchObject({ status: 400, message });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  test.each([
    ["missing", []],
    ["archived", [{ ...gear, isActive: false }]],
  ])("rejects a %s listing before querying overlaps", async (_, rows) => {
    const { prisma, service } = setup();
    prisma.gearItem.findMany.mockResolvedValue(rows);
    await expect(service.create(customer.id, valid)).rejects.toMatchObject({
      status: 400,
      message: "کالای انتخابی در دسترس نیست",
    });
    expect(prisma.rentalOrderItem.findMany).not.toHaveBeenCalled();
    expect(prisma.rentalOrder.create).not.toHaveBeenCalled();
  });

  test.each([
    [
      "uses a legacy ID and defaults quantity",
      [{ gearId: gear.id }],
      "   ",
      5_000_000,
      null,
    ],
    [
      "honors explicit quantities across listings",
      [{ gearItemId: gear.id, quantity: 2 }, { gearItemId: "gear-2" }],
      "  Handle carefully  ",
      12_000_000,
      "Handle carefully",
    ],
  ])("%s", async (_, items, notes, totalAmount, expectedNotes) => {
    const { prisma, service } = setup();
    prisma.gearItem.findMany.mockResolvedValue([
      gear,
      { ...gear, id: "gear-2", pricePerDay: 1_000_000 },
    ]);
    await expect(
      service.create(customer.id, { ...valid, items, notes }),
    ).resolves.toMatchObject({ totalAmount, notes: expectedNotes });
    const [{ data }] = prisma.rentalOrder.create.mock.calls[0];
    expect(
      data.items.create.map(({ gearItemId, quantity, subtotal }) => [
        gearItemId,
        quantity,
        subtotal,
      ]),
    ).toEqual(
      items.length === 1
        ? [[gear.id, 1, 5_000_000]]
        : [
            [gear.id, 2, 10_000_000],
            ["gear-2", 1, 2_000_000],
          ],
    );
  });
});

describe("provider transitions", () => {
  test.each([
    ["PLACED", "CONFIRMED"],
    ["CONFIRMED", "CANCELLED"],
    ["PAID", "PICKED_UP"],
    ["PICKED_UP", "RETURNED"],
  ])(
    "writes %s to %s for fully owned orders and refreshes availability",
    async (from, to) => {
      const { service, prisma } = setup();
      prisma.rentalOrder.findUnique.mockResolvedValue({
        ...order,
        status: from,
      });
      await expect(
        service.updateStatusByProvider(gear.providerId, order.id, to),
      ).resolves.toMatchObject({ status: to });
      expect(prisma.rentalOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: order.id },
          data: { status: to },
        }),
      );
      expect(prisma.gearItem.update).toHaveBeenCalledWith({
        where: { id: gear.id },
        data: { availableStock: 3 },
      });
    },
  );

  test.each([
    ["missing order", null, "CONFIRMED", 404],
    ["empty order", { ...order, items: [] }, "CONFIRMED", 403],
    ["direct settlement", order, "PAID", 409],
    ["skipped pickup", { ...order, status: "PAID" }, "RETURNED", 409],
  ])("rejects %s and performs no writes", async (_, row, target, status) => {
    const { service, prisma } = setup();
    prisma.rentalOrder.findUnique.mockResolvedValue(row);
    await expect(
      service.updateStatusByProvider(gear.providerId, order.id, target),
    ).rejects.toMatchObject({ status });
    expect(prisma.rentalOrder.update).not.toHaveBeenCalled();
    expect(prisma.gearItem.update).not.toHaveBeenCalled();
  });
});

describe("customer and admin reads", () => {
  test.each([
    [1, 2, 0],
    [3, 2, 4],
  ])("scopes customer page %i with limit %i", async (page, limit, skip) => {
    const { service, prisma } = setup();
    await expect(
      service.listForCustomer(customer.id, page, limit),
    ).resolves.toMatchObject({
      data: [{ id: order.id }],
      meta: { page, limit, total: 5, totalPages: 3 },
    });
    expect(prisma.rentalOrder.count).toHaveBeenCalledWith({
      where: { customerId: customer.id },
    });
    expect(prisma.rentalOrder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip,
        take: limit,
        where: { customerId: customer.id },
      }),
    );
  });

  test.each([
    {},
    { status: "PLACED" },
    { customerId: customer.id },
    { status: "PLACED", customerId: customer.id },
  ])("applies the supplied admin filters %j", async (where) => {
    const { service, prisma } = setup();
    await expect(
      service.listForAdmin({ page: 1, limit: 10, skip: 0, ...where }),
    ).resolves.toMatchObject({
      data: [{ customer: { email: customer.email } }],
    });
    expect(prisma.rentalOrder.count).toHaveBeenCalledWith({ where });
    expect(prisma.rentalOrder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where }),
    );
  });

  test.each(["findForCustomer", "getOrderOrThrow"])(
    "%s returns an existing order and reports a missing one",
    async (method) => {
      const { service, prisma } = setup();
      const args =
        method === "findForCustomer" ? [customer.id, order.id] : [order.id];
      await expect(service[method](...args)).resolves.toMatchObject({
        id: order.id,
      });
      const lookup =
        method === "findForCustomer"
          ? prisma.rentalOrder.findFirst
          : prisma.rentalOrder.findUnique;
      expect(lookup.mock.calls[0][0].where).toEqual(
        method === "findForCustomer"
          ? { id: order.id, customerId: customer.id }
          : { id: order.id },
      );
      lookup.mockResolvedValue(null);
      await expect(service[method](...args)).rejects.toMatchObject({
        status: 404,
      });
    },
  );

  test.each([
    ["unknown", null, 404],
    ["paid", { ...order, status: "PAID" }, 409],
    ["returned", { ...order, status: "RETURNED" }, 409],
  ])("does not cancel a %s order", async (_, row, status) => {
    const { service, prisma } = setup();
    prisma.rentalOrder.findFirst.mockResolvedValue(row);
    await expect(
      service.cancelByCustomer(customer.id, order.id),
    ).rejects.toMatchObject({ status });
    expect(prisma.rentalOrder.update).not.toHaveBeenCalled();
  });
});
