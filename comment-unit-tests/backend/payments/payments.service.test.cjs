/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const {
  PaymentsService,
} = require("../../../backend/src/payments/payments.service");
const {
  customer,
  gear,
  order,
  payment,
  timestamp,
  mockTransactions,
} = require("../../support/backend-fixtures.cjs");

function setup() {
  const prisma = mockTransactions({
    rentalOrder: {
      findUnique: jest.fn().mockResolvedValue(order),
      update: jest.fn(),
    },
    payment: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ ...payment, rentalOrder: order }),
      findUniqueOrThrow: jest.fn().mockResolvedValue(payment),
      create: jest.fn().mockResolvedValue(payment),
      update: jest.fn().mockResolvedValue(payment),
      count: jest.fn().mockResolvedValue(3),
      findMany: jest
        .fn()
        .mockResolvedValue([{ ...payment, paidAt: timestamp }]),
    },
    gearItem: {
      findUnique: jest.fn().mockResolvedValue({ stock: 5 }),
      update: jest.fn(),
    },
    rentalOrderItem: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 1 } }),
    },
  });
  return {
    service: new PaymentsService(prisma, { get: () => undefined }),
    prisma,
  };
}

test.each([
  ["missing order", null, 404, "سفارش یافت نشد"],
  [
    "another customer's order",
    { ...order, customerId: "other" },
    404,
    "سفارش یافت نشد",
  ],
  [
    "paid order",
    { ...order, status: "PAID" },
    409,
    "این سفارش قبلاً پرداخت شده است",
  ],
  [
    "cancelled order",
    { ...order, status: "CANCELLED" },
    409,
    "این سفارش قابل پرداخت نیست",
  ],
  [
    "returned order",
    { ...order, status: "RETURNED" },
    409,
    "این سفارش قابل پرداخت نیست",
  ],
  [
    "completed payment",
    { ...order, payment: { ...payment, status: "COMPLETED" } },
    409,
    "پرداخت این سفارش قبلاً انجام شده است",
  ],
])("createPayment refuses %s", async (_, row, status, message) => {
  const { service, prisma } = setup();
  prisma.rentalOrder.findUnique.mockResolvedValue(row);
  await expect(
    service.createPayment(customer.id, { rentalOrderId: order.id }),
  ).rejects.toMatchObject({ status, message });
  expect(prisma.payment.create).not.toHaveBeenCalled();
  expect(prisma.payment.update).not.toHaveBeenCalled();
  expect(prisma.payment.findUniqueOrThrow).not.toHaveBeenCalled();
});

test.each(["PENDING", "FAILED"])(
  "resets a prior %s payment for a confirmed order",
  async (status) => {
    const { service, prisma } = setup();
    prisma.rentalOrder.findUnique.mockResolvedValue({
      ...order,
      status: "CONFIRMED",
      payment: { ...payment, status },
    });
    await expect(
      service.createPayment(customer.id, { rentalOrderId: order.id }),
    ).resolves.toMatchObject({
      payment: { id: payment.id, status: "PENDING" },
      redirectUrl: expect.stringMatching(
        /^http:\/\/localhost:8000\/api\/v1\/payments\/simulate\//,
      ),
    });
    expect(prisma.payment.update).toHaveBeenCalledWith({
      where: { id: payment.id },
      data: expect.objectContaining({
        paidAt: null,
        amount: order.totalAmount,
        status: "PENDING",
        method: "SIMULATED",
      }),
    });
    expect(prisma.payment.create).not.toHaveBeenCalled();
  },
);

test.each([
  ["missing payment", null, 404, "پرداخت یافت نشد"],
  [
    "another user's payment",
    { ...payment, userId: "other" },
    404,
    "پرداخت یافت نشد",
  ],
  [
    "failed payment",
    { ...payment, status: "FAILED" },
    409,
    "این پرداخت ناموفق بوده است",
  ],
  [
    "pending payment for a returned rental",
    { ...payment, rentalOrder: { ...order, status: "RETURNED" } },
    409,
    "این سفارش در وضعیت فعلی قابل پرداخت نیست",
  ],
  [
    "pending payment for a cancelled rental",
    { ...payment, rentalOrder: { ...order, status: "CANCELLED" } },
    409,
    "این سفارش در وضعیت فعلی قابل پرداخت نیست",
  ],
])("complete refuses %s before writes", async (_, row, status, message) => {
  const { service, prisma } = setup();
  prisma.payment.findUnique.mockResolvedValue(row);
  await expect(service.complete(payment.id, customer.id)).rejects.toMatchObject(
    { status, message },
  );
  expect(prisma.payment.update).not.toHaveBeenCalled();
  expect(prisma.rentalOrder.update).not.toHaveBeenCalled();
  expect(prisma.gearItem.update).not.toHaveBeenCalled();
});

test.each(["PLACED", "CONFIRMED"])(
  "settles a %s rental and prevents duplicate settlement on retry",
  async (status) => {
    const { service, prisma } = setup();
    prisma.payment.findUnique
      .mockResolvedValueOnce({ ...payment, rentalOrder: { ...order, status } })
      .mockResolvedValueOnce({ ...payment, status: "COMPLETED" });
    await expect(service.complete(payment.id, customer.id)).resolves.toEqual({
      orderId: order.id,
    });
    await expect(service.complete(payment.id, customer.id)).resolves.toEqual({
      orderId: order.id,
    });
    expect(prisma.payment.update).toHaveBeenCalledTimes(1);
    expect(prisma.rentalOrder.update).toHaveBeenCalledWith({
      where: { id: order.id },
      data: { status: "PAID" },
    });
    expect(prisma.gearItem.update).toHaveBeenCalledWith({
      where: { id: gear.id },
      data: { availableStock: 4 },
    });
  },
);

test.each([null, { ...payment, userId: "other" }])(
  "cancel refuses an inaccessible payment %#",
  async (row) => {
    const { service, prisma } = setup();
    prisma.payment.findUnique.mockResolvedValue(row);
    await expect(service.cancel(payment.id, customer.id)).rejects.toMatchObject(
      { status: 404 },
    );
    expect(prisma.payment.update).not.toHaveBeenCalled();
  },
);

test.each(["FAILED", "COMPLETED"])(
  "cancel leaves a %s payment unchanged",
  async (status) => {
    const { service, prisma } = setup();
    prisma.payment.findUnique.mockResolvedValue({ ...payment, status });
    await expect(service.cancel(payment.id, customer.id)).resolves.toEqual({
      orderId: order.id,
    });
    expect(prisma.payment.update).not.toHaveBeenCalled();
  },
);

test.each([
  [24, 2],
  [25, 3],
  [0, 0],
])(
  "simulation context converts %i Rial to %i Toman",
  async (amount, amountToman) => {
    const { service, prisma } = setup();
    prisma.payment.findUnique.mockResolvedValue({ ...payment, amount });
    await expect(service.getSimulationContext(payment.id)).resolves.toEqual({
      paymentId: payment.id,
      orderId: order.id,
      amountRial: amount,
      amountToman,
      status: payment.status,
    });
  },
);

test("simulation context is null when the payment is absent", async () => {
  const { service, prisma } = setup();
  prisma.payment.findUnique.mockResolvedValue(null);
  await expect(service.getSimulationContext(payment.id)).resolves.toBeNull();
});

test.each([
  [1, 0],
  [2, 2],
])("listForUser scopes and serializes page %i", async (page, skip) => {
  const { service, prisma } = setup();
  await expect(
    service.listForUser(customer.id, page, 2),
  ).resolves.toMatchObject({
    data: [{ id: payment.id, paidAt: timestamp.toISOString() }],
    meta: { page, limit: 2, total: 3, totalPages: 2 },
  });
  const where = { userId: customer.id };
  expect(prisma.payment.count).toHaveBeenCalledWith({ where });
  expect(prisma.payment.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where, skip, take: 2 }),
  );
});
