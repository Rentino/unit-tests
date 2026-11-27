/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const { TokenService } = require("../../../backend/src/auth/token.service");

const raw = "example-refresh-token";
const keys = {
  JWT_ACCESS_SECRET: "access-test",
  JWT_REFRESH_SECRET: "refresh-test",
};
const usableRow = {
  id: "token-1",
  revokedAt: null,
  expiresAt: new Date("2100-01-01T00:00:00Z"),
};

function setup(row = usableRow, settings = keys) {
  const jwt = {
    verifyAsync: jest.fn().mockResolvedValue({ sub: "customer-1" }),
  };
  const prisma = {
    refreshToken: {
      findUnique: jest.fn().mockResolvedValue(row),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const config = { get: (key, fallback) => settings[key] ?? fallback };
  return { service: new TokenService(jwt, config, prisma), jwt, prisma };
}

test.each([
  [{ JWT_REFRESH_SECRET: "refresh-test" }],
  [{ JWT_ACCESS_SECRET: "access-test" }],
  [{ JWT_ACCESS_SECRET: "", JWT_REFRESH_SECRET: "" }],
])("requires separate access and refresh configuration %#", (settings) => {
  expect(() => setup(usableRow, settings)).toThrow(
    "JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set",
  );
});

test.each([
  ["2h", "9d", 7_200_000, 777_600_000],
  ["invalid", "also invalid", 900_000, 604_800_000],
  [undefined, undefined, 900_000, 604_800_000],
])(
  "maps token durations %s and %s to cookie ages",
  (access, refresh, accessMs, refreshMs) => {
    const { service } = setup(usableRow, {
      ...keys,
      JWT_ACCESS_TTL: access,
      JWT_REFRESH_TTL: refresh,
    });
    expect(service.accessMaxAgeMs).toBe(accessMs);
    expect(service.refreshMaxAgeMs).toBe(refreshMs);
  },
);

test("verification errors reject before checking token storage", async () => {
  const { service, jwt, prisma } = setup();
  jwt.verifyAsync.mockRejectedValue(new Error("Invalid token"));
  await expect(service.consumeRefreshToken(raw)).rejects.toMatchObject({
    status: 401,
    message: "نشست شما منقضی شده است",
  });
  expect(jwt.verifyAsync).toHaveBeenCalledWith(raw, {
    secret: keys.JWT_REFRESH_SECRET,
  });
  expect(prisma.refreshToken.findUnique).not.toHaveBeenCalled();
});

test.each([
  ["missing", null],
  ["revoked", { ...usableRow, revokedAt: new Date("2026-10-01T00:00:00Z") }],
  ["expired", { ...usableRow, expiresAt: new Date("2000-01-01T00:00:00Z") }],
])("rejects a %s persisted token without updating it", async (_, row) => {
  const { service, prisma } = setup(row);
  await expect(service.consumeRefreshToken(raw)).rejects.toMatchObject({
    status: 401,
  });
  expect(prisma.refreshToken.findUnique).toHaveBeenCalledWith({
    where: { tokenHash: service.hashToken(raw) },
  });
  expect(prisma.refreshToken.update).not.toHaveBeenCalled();
});

test.each(["customer-1", "customer-2"])(
  "consuming a valid token returns its subject %s and revokes the row",
  async (sub) => {
    const { service, jwt, prisma } = setup();
    jwt.verifyAsync.mockResolvedValue({ sub });
    await expect(service.consumeRefreshToken(raw)).resolves.toBe(sub);
    expect(prisma.refreshToken.update).toHaveBeenCalledWith({
      where: { id: usableRow.id },
      data: { revokedAt: expect.any(Date) },
    });
  },
);

test.each([0, 1])(
  "logout resolves if %i unrevoked token rows match",
  async (count) => {
    const { service, prisma } = setup();
    prisma.refreshToken.updateMany.mockResolvedValue({ count });
    await expect(service.revoke(raw)).resolves.toBeUndefined();
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { tokenHash: service.hashToken(raw), revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  },
);
