/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("bcryptjs", () => ({ hash: jest.fn(), compare: jest.fn() }));

const bcrypt = require("bcryptjs");
const { AuthService } = require("../../../backend/src/auth/auth.service");
const { customer } = require("../../support/backend-fixtures.cjs");

const signed = { accessToken: "access-test", refreshToken: "refresh-test" };
const login = { email: "  CUSTOMER@Example.test ", password: "ValidPassword1" };

function setup() {
  bcrypt.hash.mockReset().mockResolvedValue("bcrypt-test-digest");
  bcrypt.compare.mockReset().mockResolvedValue(true);
  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue(customer),
      create: jest.fn(async ({ data }) => ({ ...customer, ...data })),
    },
  };
  const tokens = {
    issueTokens: jest.fn().mockResolvedValue(signed),
    consumeRefreshToken: jest.fn().mockResolvedValue(customer.id),
    revoke: jest.fn().mockResolvedValue(undefined),
  };
  return { prisma, tokens, service: new AuthService(prisma, tokens) };
}

test.each(["CUSTOMER", "PROVIDER"])(
  "register normalizes input and issues a session for %s",
  async (role) => {
    const { service, prisma, tokens } = setup();
    prisma.user.findUnique.mockResolvedValue(null);
    const result = await service.register({
      ...login,
      name: "  Test Person  ",
      role,
    });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: customer.email },
    });
    expect(bcrypt.hash).toHaveBeenCalledWith(login.password, 10);
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        name: "Test Person",
        email: customer.email,
        passwordHash: "bcrypt-test-digest",
        role,
      },
    });
    expect(tokens.issueTokens).toHaveBeenCalledWith(
      expect.objectContaining({ email: customer.email, role }),
    );
    expect(result).toMatchObject({
      ...signed,
      user: { name: "Test Person", email: customer.email, role },
    });
    expect(result.user).not.toHaveProperty("passwordHash");
  },
);

test("register refuses a duplicate email before hashing or issuing tokens", async () => {
  const { service, prisma, tokens } = setup();
  await expect(
    service.register({ ...login, name: "Duplicate", role: "CUSTOMER" }),
  ).rejects.toMatchObject({ status: 409 });
  expect(bcrypt.hash).not.toHaveBeenCalled();
  expect(prisma.user.create).not.toHaveBeenCalled();
  expect(tokens.issueTokens).not.toHaveBeenCalled();
});

test.each(["  CUSTOMER@EXAMPLE.TEST ", "customer@example.test"])(
  "login accepts a valid account for %s",
  async (email) => {
    const { service, prisma, tokens } = setup();
    await expect(
      service.login({ email, password: login.password }),
    ).resolves.toMatchObject({ ...signed, user: { id: customer.id } });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: customer.email },
    });
    expect(bcrypt.compare).toHaveBeenCalledWith(
      login.password,
      customer.passwordHash,
    );
    expect(tokens.issueTokens).toHaveBeenCalledWith(customer);
  },
);

test.each([
  ["unknown email", null, true, 401, 0],
  ["wrong password", customer, false, 401, 1],
  [
    "suspended account with correct password",
    { ...customer, status: "SUSPENDED" },
    true,
    403,
    1,
  ],
  [
    "suspended account with wrong password",
    { ...customer, status: "SUSPENDED" },
    false,
    401,
    1,
  ],
])(
  "login rejects %s without issuing a session",
  async (_, row, passwordMatches, status, comparisons) => {
    const { service, prisma, tokens } = setup();
    prisma.user.findUnique.mockResolvedValue(row);
    bcrypt.compare.mockResolvedValue(passwordMatches);
    await expect(service.login(login)).rejects.toMatchObject({ status });
    expect(bcrypt.compare).toHaveBeenCalledTimes(comparisons);
    expect(tokens.issueTokens).not.toHaveBeenCalled();
  },
);

test.each([
  ["getProfile", null, 401],
  ["getProfile", { ...customer, status: "SUSPENDED" }, 403],
  ["refresh", null, 401],
  ["refresh", { ...customer, status: "SUSPENDED" }, 403],
])(
  "%s rejects missing or suspended users (%#)",
  async (method, row, status) => {
    const { service, prisma, tokens } = setup();
    prisma.user.findUnique.mockResolvedValue(row);
    await expect(
      service[method](method === "refresh" ? "prior-token" : customer.id),
    ).rejects.toMatchObject({ status });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: customer.id },
    });
    expect(tokens.issueTokens).not.toHaveBeenCalled();
  },
);

test.each([null, "/avatar.jpg"])(
  "getProfile returns public fields with avatar %s",
  async (avatarUrl) => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValue({ ...customer, avatarUrl });
    const profile = await service.getProfile(customer.id);
    expect(profile).toMatchObject({
      id: customer.id,
      avatar: avatarUrl,
      avatarUrl,
    });
    expect(profile).not.toHaveProperty("passwordHash");
  },
);

test("refresh propagates a token rejection without looking up a user", async () => {
  const { service, prisma, tokens } = setup();
  const error = new Error("Invalid session");
  tokens.consumeRefreshToken.mockRejectedValue(error);
  await expect(service.refresh("prior-token")).rejects.toBe(error);
  expect(prisma.user.findUnique).not.toHaveBeenCalled();
  expect(tokens.issueTokens).not.toHaveBeenCalled();
});

test.each(["presented", undefined])(
  "logout delegates revocation with %s",
  async (token) => {
    const { service, tokens } = setup();
    await expect(service.logout(token)).resolves.toBeUndefined();
    expect(tokens.revoke).toHaveBeenCalledWith(token);
  },
);
