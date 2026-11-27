/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} = require("@nestjs/common");
const {
  ProviderGearController,
} = require("../../../backend/src/gear/provider-gear.controller");

const principal = { id: "provider-a", role: "PROVIDER" };
const otherPrincipal = { id: "provider-b", role: "PROVIDER" };
const listing = { name: "Studio Lights", stock: 2, pricePerDay: 300000 };
const query = { page: 3, limit: 4, category: "lighting" };

test.each([
  [
    "findAll",
    "findForProvider",
    [principal, query],
    [principal.id, query],
    { data: [] },
  ],
  [
    "create",
    "create",
    [principal, listing],
    [principal.id, listing],
    { id: "new-1" },
  ],
  [
    "update",
    "update",
    [otherPrincipal, "listing-5", { stock: 1 }],
    [otherPrincipal.id, "listing-5", { stock: 1 }],
    { stock: 1 },
  ],
  [
    "remove",
    "remove",
    [principal, "listing-5"],
    [principal.id, "listing-5"],
    { archived: true },
  ],
  [
    "remove",
    "remove",
    [otherPrincipal, "listing-6"],
    [otherPrincipal.id, "listing-6"],
    { deleted: true },
  ],
])(
  "passes provider identity to %s via %s %#",
  async (method, serviceMethod, args, expected, result) => {
    const service = {
      [serviceMethod]: jest.fn().mockResolvedValueOnce(result),
    };
    const controller = new ProviderGearController(service);
    await expect(controller[method](...args)).resolves.toBe(result);
    expect(service[serviceMethod].mock.calls).toEqual([expected]);
  },
);

test.each([
  ["create", [principal, listing], new BadRequestException("Category missing")],
  ["update", [principal, "listing-5", { stock: 1 }], new ForbiddenException()],
  ["remove", [principal, "missing"], new NotFoundException()],
])("preserves a service rejection during %s", async (method, args, failure) => {
  const service = { [method]: jest.fn().mockRejectedValueOnce(failure) };
  const controller = new ProviderGearController(service);
  await expect(controller[method](...args)).rejects.toBe(failure);
  expect(service[method]).toHaveBeenCalledTimes(1);
});
