/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const { UsersService } = require("../../../backend/src/users/users.service");
const {
  customer,
  mockTransactions,
} = require("../../support/backend-fixtures.cjs");

function setup() {
  const prisma = mockTransactions({
    user: {
      update: jest.fn(async ({ data }) => ({ ...customer, ...data })),
      findUnique: jest.fn().mockResolvedValue(customer),
      count: jest.fn().mockResolvedValue(4),
      findMany: jest.fn().mockResolvedValue([customer]),
    },
  });
  return { service: new UsersService(prisma), prisma };
}

test.each([
  [{}, {}],
  [{ name: "  New Name  " }, { name: "New Name" }],
  [{ avatarUrl: "" }, { avatarUrl: null }],
  [
    { avatarUrl: "https://example.test/profile.png" },
    { avatarUrl: "https://example.test/profile.png" },
  ],
])("updateProfile applies the provided fields %#", async (dto, data) => {
  const { service, prisma } = setup();
  const result = await service.updateProfile(customer.id, dto);
  expect(prisma.user.update).toHaveBeenCalledWith({
    where: { id: customer.id },
    data,
  });
  expect(result).toMatchObject({ id: customer.id, ...data });
  expect(result).not.toHaveProperty("passwordHash");
});

test.each([
  [{ role: "PROVIDER" }, { role: "PROVIDER" }],
  [
    { status: "SUSPENDED", name: "  New Name  " },
    { status: "SUSPENDED", name: "New Name" },
  ],
  [{}, {}],
])("adminUpdateUser applies only provided fields %#", async (dto, data) => {
  const { service, prisma } = setup();
  const result = await service.adminUpdateUser(customer.id, dto);
  expect(prisma.user.findUnique).toHaveBeenCalledWith({
    where: { id: customer.id },
    select: { id: true },
  });
  expect(prisma.user.update).toHaveBeenCalledWith({
    where: { id: customer.id },
    data,
  });
  expect(result).toMatchObject(data);
  expect(result).not.toHaveProperty("passwordHash");
});

test("adminUpdateUser returns 404 before writing when the user is missing", async () => {
  const { service, prisma } = setup();
  prisma.user.findUnique.mockResolvedValue(null);
  await expect(
    service.adminUpdateUser("missing", { status: "SUSPENDED" }),
  ).rejects.toMatchObject({ status: 404 });
  expect(prisma.user.update).not.toHaveBeenCalled();
});

test.each([
  [1, 0],
  [2, 2],
])("listUsers sorts descending and serializes page %i", async (page, skip) => {
  const { service, prisma } = setup();
  const result = await service.listUsers(page, 2);
  expect(result).toMatchObject({
    data: [{ id: customer.id, createdAt: customer.createdAt.toISOString() }],
    meta: { page, limit: 2, total: 4, totalPages: 2 },
  });
  expect(result.data[0]).not.toHaveProperty("passwordHash");
  expect(prisma.user.findMany).toHaveBeenCalledWith({
    orderBy: { createdAt: "desc" },
    skip,
    take: 2,
  });
});
