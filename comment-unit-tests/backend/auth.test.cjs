/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
require("reflect-metadata");

const { UnauthorizedException } = require("@nestjs/common");
const { ConfigService } = require("@nestjs/config");
const { JwtService } = require("@nestjs/jwt");
const { createHash } = require("node:crypto");
const { plainToInstance } = require("class-transformer");
const { validate } = require("class-validator");
const { AuthController } = require("../../backend/src/auth/auth.controller");
const { AuthService } = require("../../backend/src/auth/auth.service");
const { RegisterDto } = require("../../backend/src/auth/dto/register.dto");
const { TokenService } = require("../../backend/src/auth/token.service");
const { customer } = require("../support/backend-fixtures.cjs");

const accessSecret = "unit-test access key";
const refreshSecret = "unit-test refresh key";
const config = new ConfigService({
  JWT_ACCESS_SECRET: accessSecret,
  JWT_REFRESH_SECRET: refreshSecret,
  JWT_ACCESS_TTL: "15m",
  JWT_REFRESH_TTL: "7d",
});

test.each(["CUSTOMER", "PROVIDER", "ADMIN"])(
  "validates public registration as %s",
  async (role) => {
    const dto = plainToInstance(RegisterDto, {
      name: customer.name,
      email: customer.email,
      password: "TestPassword7",
      role,
    });
    const errors = await validate(dto);
    expect(errors.map(({ property }) => property)).toEqual(
      role === "ADMIN" ? ["role"] : [],
    );
  },
);

test("issues a short-lived access JWT and only persists the refresh token hash", async () => {
  const jwt = new JwtService();
  const refreshToken = { create: jest.fn() };
  const service = new TokenService(jwt, config, { refreshToken });
  const tokens = await service.issueTokens(customer);

  const access = jwt.verify(tokens.accessToken, { secret: accessSecret });
  const refresh = jwt.verify(tokens.refreshToken, { secret: refreshSecret });
  expect(access).toMatchObject({ sub: customer.id, role: customer.role });
  expect(access.exp - access.iat).toBe(15 * 60);
  expect(refresh.exp - refresh.iat).toBe(7 * 24 * 60 * 60);
  expect(refreshToken.create).toHaveBeenCalledTimes(1);
  expect(refreshToken.create).toHaveBeenCalledWith({
    data: {
      userId: customer.id,
      tokenHash: createHash("sha256").update(tokens.refreshToken).digest("hex"),
      expiresAt: expect.any(Date),
    },
  });
});

test("rotates the presented refresh token and returns new tokens and a public user", async () => {
  const jwt = new JwtService();
  let stored;
  const refreshToken = {
    create: jest.fn(async ({ data }) => {
      stored = { id: "token-row", ...data, revokedAt: null };
    }),
    findUnique: jest.fn(async ({ where }) =>
      stored?.tokenHash === where.tokenHash ? stored : null,
    ),
    update: jest.fn(async ({ data }) => {
      stored = { ...stored, ...data };
    }),
  };
  const prisma = {
    refreshToken,
    user: { findUnique: jest.fn().mockResolvedValue(customer) },
  };
  const tokens = new TokenService(jwt, config, prisma);
  const initial = await tokens.issueTokens(customer);
  const auth = new AuthService(prisma, tokens);

  const result = await auth.refresh(initial.refreshToken);
  expect(refreshToken.update).toHaveBeenCalledWith({
    where: { id: "token-row" },
    data: { revokedAt: expect.any(Date) },
  });
  expect(result.refreshToken).not.toBe(initial.refreshToken);
  expect(result.user).toEqual({
    id: customer.id,
    name: customer.name,
    email: customer.email,
    role: customer.role,
    status: customer.status,
    avatar: null,
    avatarUrl: null,
    createdAt: customer.createdAt.toISOString(),
  });
  await expect(auth.refresh(initial.refreshToken)).rejects.toBeInstanceOf(
    UnauthorizedException,
  );
});

test("revokes only the presented refresh token and tolerates an absent token or a storage error", async () => {
  const updateMany = jest
    .fn()
    .mockRejectedValue(new Error("Storage unavailable"));
  const service = new TokenService(new JwtService(), config, {
    refreshToken: { updateMany },
  });
  await expect(service.revoke(undefined)).resolves.toBeUndefined();
  expect(updateMany).not.toHaveBeenCalled();
  await expect(service.revoke("presented token")).resolves.toBeUndefined();
  expect(updateMany).toHaveBeenCalledWith({
    where: {
      tokenHash: createHash("sha256").update("presented token").digest("hex"),
      revokedAt: null,
    },
    data: { revokedAt: expect.any(Date) },
  });
});

test("sets production auth cookies on login and clears them on logout", async () => {
  const auth = {
    login: jest
      .fn()
      .mockResolvedValue({
        user: { id: customer.id },
        accessToken: "access",
        refreshToken: "refresh",
      }),
    logout: jest.fn(),
  };
  const cookies = { cookie: jest.fn(), clearCookie: jest.fn() };
  const controller = new AuthController(
    auth,
    { accessMaxAgeMs: 900_000, refreshMaxAgeMs: 604_800_000 },
    new ConfigService({ NODE_ENV: "production" }),
  );
  await expect(
    controller.login(
      { email: customer.email, password: "TestPassword7" },
      cookies,
    ),
  ).resolves.toEqual({ user: { id: customer.id } });
  const attributes = {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
  };
  expect(cookies.cookie.mock.calls).toEqual([
    ["accessToken", "access", { ...attributes, maxAge: 900_000 }],
    ["refreshToken", "refresh", { ...attributes, maxAge: 604_800_000 }],
  ]);
  await controller.logout({ cookies: { refreshToken: "refresh" } }, cookies);
  expect(auth.logout).toHaveBeenCalledWith("refresh");
  expect(cookies.clearCookie.mock.calls).toEqual([
    ["accessToken", { path: "/" }],
    ["refreshToken", { path: "/" }],
  ]);
});
