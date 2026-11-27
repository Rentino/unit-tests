/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const {
  HealthController,
} = require("../../../backend/src/health/health.controller");
const { PrismaService } = require("../../../backend/src/prisma/prisma.service");

test.each([
  [[], "ok", "up"],
  [[{ "?column?": 1 }], "ok", "up"],
])(
  "reports healthy on a successful database probe %#",
  async (value, status, database) => {
    const query = jest.fn().mockResolvedValue(value);
    const result = await new HealthController({ $queryRaw: query }).check();
    expect(result).toMatchObject({
      status,
      database,
      timestamp: expect.any(String),
    });
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
    expect(query.mock.calls[0][0][0]).toBe("SELECT 1");
  },
);

test.each([new Error("Connection refused"), new Error("Timeout")])(
  "degrades gracefully for %s",
  async (failure) => {
    const query = jest.fn().mockRejectedValue(failure);
    await expect(
      new HealthController({ $queryRaw: query }).check(),
    ).resolves.toMatchObject({ status: "degraded", database: "down" });
  },
);

describe.each([
  ["onModuleInit", "$connect"],
  ["onModuleDestroy", "$disconnect"],
])("%s", (method, dependency) => {
  test("waits for the corresponding client lifecycle method", async () => {
    const callback = jest.fn().mockResolvedValue(undefined);
    await expect(
      PrismaService.prototype[method].call({ [dependency]: callback }),
    ).resolves.toBeUndefined();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  test("preserves the connection failure for the caller", async () => {
    const failure = new Error("Database unavailable");
    const callback = jest.fn().mockRejectedValue(failure);
    await expect(
      PrismaService.prototype[method].call({ [dependency]: callback }),
    ).rejects.toBe(failure);
  });
});
