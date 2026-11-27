/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
require("reflect-metadata");

const {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} = require("@nestjs/common");
const { ConfigService } = require("@nestjs/config");
const { API_PREFIX } = require("../../backend/src/common/constants");
const {
  PaymentsService,
} = require("../../backend/src/payments/payments.service");
const {
  renderSimulatedGateway,
} = require("../../backend/src/payments/simulated-gateway");
const {
  recomputeAvailability,
} = require("../../backend/src/rentals/availability");
const {
  allowedTransitions,
  BLOCKING_STATUSES,
  RESERVING_STATUSES,
} = require("../../backend/src/rentals/rental-status");
const { RentalsService } = require("../../backend/src/rentals/rentals.service");
const {
  customer,
  gear,
  order,
  payment,
  mockTransactions,
} = require("../support/backend-fixtures.cjs");

test.each([
  ["PLACED", ["CANCELLED"], ["CONFIRMED", "CANCELLED"], ["PAID"]],
  ["CONFIRMED", ["CANCELLED"], ["CANCELLED"], ["PAID"]],
  ["PAID", [], ["PICKED_UP"], []],
  ["PICKED_UP", [], ["RETURNED"], []],
  ["RETURNED", [], [], []],
  ["CANCELLED", [], [], []],
])(
  "restricts transitions from %s to the allowed actors",
  (status, customer, provider, system) => {
    expect(allowedTransitions(status, "CUSTOMER")).toEqual(customer);
    expect(allowedTransitions(status, "PROVIDER")).toEqual(provider);
    expect(allowedTransitions(status, "SYSTEM")).toEqual(system);
  },
);

test("blocks placed rentals on overlapping dates and reserves displayed stock from confirmation", () => {
  expect(BLOCKING_STATUSES).toEqual([
    "PLACED",
    "CONFIRMED",
    "PAID",
    "PICKED_UP",
  ]);
  expect(RESERVING_STATUSES).toEqual(["CONFIRMED", "PAID", "PICKED_UP"]);
});

test.each([
  [3, 2],
  [null, 5],
  [6, 0],
])(
  "recomputes stock of five with %j reserved units to %d",
  async (quantity, availableStock) => {
    const tx = {
      gearItem: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValue({ stock: 5 }),
        update: jest.fn(),
      },
      rentalOrderItem: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { quantity } }),
      },
    };
    await recomputeAvailability(tx, ["missing", gear.id, gear.id]);
    await recomputeAvailability(tx, [gear.id]);

    expect(tx.rentalOrderItem.aggregate).toHaveBeenCalledWith({
      where: {
        gearItemId: gear.id,
        rentalOrder: { status: { in: ["CONFIRMED", "PAID", "PICKED_UP"] } },
      },
      _sum: { quantity: true },
    });
    expect(tx.gearItem.update.mock.calls).toEqual(
      Array.from({ length: 2 }, () => [
        { where: { id: gear.id }, data: { availableStock } },
      ]),
    );
  },
);

test.each([
  [1, true],
  [2, false],
])(
  "checks stock against the summed overlapping reservations before booking %d unit(s)",
  async (quantity, allowed) => {
    const tx = mockTransactions({
      gearItem: { findMany: jest.fn().mockResolvedValue([gear]) },
      rentalOrderItem: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ quantity: 1 }, { quantity: 3 }]),
      },
      rentalOrder: { create: jest.fn().mockResolvedValue(order) },
    });
    const service = new RentalsService(tx);
    const result = service.create(customer.id, {
      startDate: "2026-10-10",
      endDate: "2026-10-12",
      items: [{ gearItemId: gear.id, quantity }],
    });
    if (allowed) {
      await expect(result).resolves.toMatchObject({ id: order.id });
      expect(tx.rentalOrder.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            totalAmount: 5_000_000,
            items: {
              create: [
                {
                  gearItemId: gear.id,
                  quantity,
                  pricePerDay: 2_500_000,
                  subtotal: 5_000_000,
                },
              ],
            },
          }),
        }),
      );
    } else {
      await expect(result).rejects.toBeInstanceOf(ConflictException);
      expect(tx.rentalOrder.create).not.toHaveBeenCalled();
    }
    expect(tx.rentalOrderItem.findMany).toHaveBeenCalledWith({
      where: {
        gearItemId: gear.id,
        rentalOrder: {
          status: { in: ["PLACED", "CONFIRMED", "PAID", "PICKED_UP"] },
          startDate: { lt: order.endDate },
          endDate: { gt: order.startDate },
        },
      },
      select: { quantity: true },
    });
  },
);

test("rejects zero-day rentals before starting a transaction", async () => {
  const prisma = mockTransactions({});
  await expect(
    new RentalsService(prisma).create(customer.id, {
      startDate: "2026-10-10",
      endDate: "2026-10-10",
      items: [{ gearId: gear.id }],
    }),
  ).rejects.toBeInstanceOf(BadRequestException);
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

test("lists orders with a provider's gear and requires ownership of every item for a status change", async () => {
  const mixedOrder = {
    ...order,
    items: [
      ...order.items,
      {
        ...order.items[0],
        gearItem: { ...gear, providerId: "other-provider" },
      },
    ],
  };
  const prisma = mockTransactions({
    rentalOrder: {
      count: jest.fn().mockResolvedValue(1),
      findMany: jest.fn().mockResolvedValue([mixedOrder]),
      findUnique: jest.fn().mockResolvedValue(mixedOrder),
      update: jest.fn(),
    },
  });
  const service = new RentalsService(prisma);
  const page = await service.listForProvider(gear.providerId, 1, 10);
  expect(page.data.map(({ id }) => id)).toEqual([order.id]);
  expect(prisma.rentalOrder.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { items: { some: { gearItem: { providerId: gear.providerId } } } },
    }),
  );
  await expect(
    service.updateStatusByProvider(gear.providerId, order.id, "CONFIRMED"),
  ).rejects.toBeInstanceOf(ForbiddenException);
  expect(prisma.rentalOrder.update).not.toHaveBeenCalled();
});

test("customer cancellation releases available stock", async () => {
  const tx = mockTransactions({
    gearItem: {
      findUnique: jest.fn().mockResolvedValue({ stock: 5 }),
      update: jest.fn(),
    },
    rentalOrderItem: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: null } }),
    },
    rentalOrder: {
      findFirst: jest.fn().mockResolvedValue({ ...order, status: "CONFIRMED" }),
      update: jest.fn().mockResolvedValue({ ...order, status: "CANCELLED" }),
    },
  });
  await expect(
    new RentalsService(tx).cancelByCustomer(customer.id, order.id),
  ).resolves.toMatchObject({ status: "CANCELLED" });
  expect(tx.rentalOrder.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: order.id, customerId: customer.id },
    }),
  );
  expect(tx.gearItem.update).toHaveBeenCalledWith({
    where: { id: gear.id },
    data: { availableStock: 5 },
  });
});

test.each([
  ["create", null],
  ["update", { ...payment, status: "FAILED" }],
])(
  "uses %s to start a pending payment with a local simulation URL",
  async (operation, priorPayment) => {
    const prisma = {
      payment: {
        create: jest.fn().mockResolvedValue(payment),
        update: jest.fn().mockResolvedValue(payment),
        findUniqueOrThrow: jest.fn().mockResolvedValue(payment),
      },
      rentalOrder: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ ...order, payment: priorPayment }),
      },
    };
    const service = new PaymentsService(
      prisma,
      new ConfigService({ API_PUBLIC_URL: "https://api.example.test" }),
    );

    const result = await service.createPayment(customer.id, {
      rentalOrderId: order.id,
    });
    expect(result).toMatchObject({
      payment: {
        id: payment.id,
        status: "PENDING",
        paidAt: null,
        amount: order.totalAmount,
      },
      redirectUrl: `https://api.example.test/${API_PREFIX}/payments/simulate/${payment.id}`,
    });
    expect(prisma.payment[operation]).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "PENDING",
          method: "SIMULATED",
          amount: order.totalAmount,
          transactionId: expect.stringMatching(/^SIM-[A-F0-9]+$/),
        }),
      }),
    );
    const unused = operation === "create" ? "update" : "create";
    expect(prisma.payment[unused]).not.toHaveBeenCalled();
  },
);

test("completes a pending payment, marks the order paid, and recomputes stock", async () => {
  const tx = mockTransactions({
    payment: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ ...payment, rentalOrder: order }),
      update: jest.fn(),
    },
    rentalOrder: { update: jest.fn() },
    gearItem: {
      findUnique: jest.fn().mockResolvedValue({ stock: 5 }),
      update: jest.fn(),
    },
    rentalOrderItem: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 1 } }),
    },
  });
  const service = new PaymentsService(tx, new ConfigService());
  await expect(service.complete(payment.id, customer.id)).resolves.toEqual({
    orderId: order.id,
  });
  expect(tx.payment.update).toHaveBeenCalledWith({
    where: { id: payment.id },
    data: { status: "COMPLETED", paidAt: expect.any(Date) },
  });
  expect(tx.rentalOrder.update).toHaveBeenCalledWith({
    where: { id: order.id },
    data: { status: "PAID" },
  });
  expect(tx.gearItem.update).toHaveBeenCalledWith({
    where: { id: gear.id },
    data: { availableStock: 4 },
  });
});

test("cancels a pending payment without changing the rental order", async () => {
  const prisma = {
    payment: {
      findUnique: jest.fn().mockResolvedValue(payment),
      update: jest.fn(),
    },
    rentalOrder: { update: jest.fn() },
  };
  await expect(
    new PaymentsService(prisma, new ConfigService()).cancel(
      payment.id,
      customer.id,
    ),
  ).resolves.toEqual({ orderId: order.id });
  expect(prisma.payment.update).toHaveBeenCalledWith({
    where: { id: payment.id },
    data: { status: "FAILED" },
  });
  expect(prisma.rentalOrder.update).not.toHaveBeenCalled();
});

test("labels the simulated gateway and uses same-origin form actions", () => {
  const ctx = {
    paymentId: payment.id,
    orderId: order.id,
    amountToman: 250_000,
    status: "PENDING",
  };
  const html = renderSimulatedGateway(ctx);
  expect(html).toContain("درگاه پرداخت آزمایشی");
  expect(html).toContain("۲۵۰٬۰۰۰ تومان");
  expect(
    [...html.matchAll(/<form method="POST" action="([^"]+)"/g)].map(
      (match) => match[1],
    ),
  ).toEqual([
    `/${API_PREFIX}/payments/${payment.id}/complete`,
    `/${API_PREFIX}/payments/${payment.id}/cancel`,
  ]);
  expect(renderSimulatedGateway({ ...ctx, status: "COMPLETED" })).not.toContain(
    "/complete",
  );
});
