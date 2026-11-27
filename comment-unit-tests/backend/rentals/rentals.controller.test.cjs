/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const {
  BadRequestException,
  ConflictException,
  NotFoundException,
} = require("@nestjs/common");
const {
  RentalsController,
} = require("../../../backend/src/rentals/rentals.controller");

const principal = { id: "customer-19", role: "CUSTOMER" };
const order = { id: "rental-27", status: "PLACED" };
const dto = {
  startDate: "2026-10-01",
  endDate: "2026-10-05",
  items: [{ gearItemId: "gear-4", quantity: 2 }],
};

test.each([
  ["create", "create", dto, [principal.id, dto], order],
  [
    "list",
    "listForCustomer",
    { page: 3, limit: 7 },
    [principal.id, 3, 7],
    { data: [order] },
  ],
  [
    "list",
    "listForCustomer",
    { page: 1, limit: 20 },
    [principal.id, 1, 20],
    { data: [] },
  ],
  ["findOne", "findForCustomer", order.id, [principal.id, order.id], order],
  [
    "cancel",
    "cancelByCustomer",
    order.id,
    [principal.id, order.id],
    { ...order, status: "CANCELLED" },
  ],
])(
  "forwards the customer ID and request arguments for %s %#",
  async (method, serviceMethod, value, expected, result) => {
    const service = {
      [serviceMethod]: jest.fn().mockResolvedValueOnce(result),
    };
    const controller = new RentalsController(service);
    await expect(controller[method](principal, value)).resolves.toBe(result);
    expect(service[serviceMethod].mock.calls).toEqual([expected]);
  },
);

test.each([
  ["create", "create", dto, new ConflictException("No stock available")],
  ["findOne", "findForCustomer", "missing", new NotFoundException()],
  [
    "cancel",
    "cancelByCustomer",
    order.id,
    new BadRequestException("Rental already ended"),
  ],
])(
  "lets Nest handle the service error for %s",
  async (method, serviceMethod, value, failure) => {
    const service = {
      [serviceMethod]: jest.fn().mockRejectedValueOnce(failure),
    };
    const controller = new RentalsController(service);
    await expect(controller[method](principal, value)).rejects.toBe(failure);
    expect(service[serviceMethod]).toHaveBeenCalledTimes(1);
  },
);
