/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const {
  PaymentsController,
} = require("../../../backend/src/payments/payments.controller");

const user = { id: "customer-1" };
const context = {
  paymentId: "payment-1",
  orderId: "order-1",
  amountToman: 3500,
  status: "PENDING",
};

function setup(frontendUrl) {
  const service = {
    createPayment: jest
      .fn()
      .mockResolvedValue({ payment: { id: context.paymentId } }),
    listForUser: jest.fn().mockResolvedValue({ data: [] }),
    getSimulationContext: jest.fn().mockResolvedValue(context),
    complete: jest.fn().mockResolvedValue({ orderId: context.orderId }),
    cancel: jest.fn().mockResolvedValue({ orderId: context.orderId }),
  };
  const controller = new PaymentsController(service, {
    get: () => frontendUrl,
  });
  const res = {
    status: jest.fn().mockReturnThis(),
    type: jest.fn().mockReturnThis(),
    send: jest.fn(),
    redirect: jest.fn(),
  };
  return { controller, service, res };
}

test.each([
  [1, 10],
  [3, 4],
])(
  "lists payments by authenticated user and page %i, limit %i",
  async (page, limit) => {
    const { controller, service } = setup();
    await expect(controller.list(user, { page, limit })).resolves.toEqual({
      data: [],
    });
    expect(service.listForUser).toHaveBeenCalledWith(user.id, page, limit);
  },
);

test.each([
  { rentalOrderId: "order-1" },
  { rentalOrderId: "order-2", method: "SIMULATED" },
])("passes the user ID and the payment payload %#", async (dto) => {
  const { controller, service } = setup();
  await expect(controller.create(user, dto)).resolves.toMatchObject({
    payment: { id: context.paymentId },
  });
  expect(service.createPayment).toHaveBeenCalledWith(user.id, dto);
});

test.each([
  ["PENDING", true],
  ["COMPLETED", false],
])(
  "renders %s simulation HTML and the allowed actions",
  async (status, submit) => {
    const { controller, service, res } = setup();
    service.getSimulationContext.mockResolvedValue({ ...context, status });
    await controller.simulate(context.paymentId, res);
    expect(service.getSimulationContext).toHaveBeenCalledWith(
      context.paymentId,
    );
    expect(res.type).toHaveBeenCalledWith("html");
    expect(res.send).toHaveBeenCalledWith(
      expect.stringContaining("درگاه پرداخت آزمایشی"),
    );
    expect(res.send.mock.calls[0][0].includes("/complete")).toBe(submit);
    expect(res.status).not.toHaveBeenCalled();
  },
);

test("renders a 404 HTML page when the simulation has no context", async () => {
  const { controller, service, res } = setup();
  service.getSimulationContext.mockResolvedValue(null);
  await controller.simulate("missing", res);
  expect(res.status).toHaveBeenCalledWith(404);
  expect(res.type).toHaveBeenCalledWith("html");
  expect(res.send).toHaveBeenCalledWith(
    expect.stringContaining("پرداخت یافت نشد"),
  );
});

describe.each([
  ["complete", "success"],
  ["cancel", "cancel"],
])("%s", (action, route) => {
  test.each([
    [undefined, "http://localhost:3000"],
    ["https://rentals.example.test", "https://rentals.example.test"],
  ])("redirects to the configured frontend %#", async (url, target) => {
    const { controller, service, res } = setup(url);
    await controller[action](context.paymentId, user, res);
    expect(service[action]).toHaveBeenCalledWith(context.paymentId, user.id);
    expect(res.redirect).toHaveBeenCalledWith(
      303,
      target + "/payment/" + route + "?order=" + context.orderId,
    );
  });

  test("propagates a service rejection without redirecting", async () => {
    const { controller, service, res } = setup();
    const failure = new Error("Failed to update payment");
    service[action].mockRejectedValue(failure);
    await expect(controller[action](context.paymentId, user, res)).rejects.toBe(
      failure,
    );
    expect(res.redirect).not.toHaveBeenCalled();
  });
});
