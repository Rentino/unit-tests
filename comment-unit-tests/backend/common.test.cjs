/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
require("reflect-metadata");

const {
  ForbiddenException,
  HttpException,
  Logger,
  UnauthorizedException,
} = require("@nestjs/common");
const { ROUTE_ARGS_METADATA } = require("@nestjs/common/constants");
const { Reflector } = require("@nestjs/core");
const { JwtService } = require("@nestjs/jwt");
const { Prisma } = require("@prisma/client");
const { plainToInstance } = require("class-transformer");
const { validate } = require("class-validator");
const { lastValueFrom, of } = require("rxjs");
const src = "../../backend/src";
const { CurrentUser } = require(
  src + "/common/decorators/current-user.decorator",
);
const { RawResponse } = require(
  src + "/common/decorators/raw-response.decorator",
);
const { ResponseMessage } = require(
  src + "/common/decorators/response-message.decorator",
);
const { Roles } = require(src + "/common/decorators/roles.decorator");
const { PaginationQueryDto } = require(src + "/common/dto/pagination.dto");
const { AllExceptionsFilter } = require(
  src + "/common/filters/http-exception.filter",
);
const { JwtAuthGuard } = require(src + "/common/guards/jwt-auth.guard");
const { RolesGuard } = require(src + "/common/guards/roles.guard");
const { Paginated } = require(src + "/common/interfaces/paginated");
const { TransformInterceptor } = require(
  src + "/common/interceptors/transform.interceptor",
);
const { validationExceptionFactory } = require(
  src + "/common/pipes/validation-exception.factory",
);
const { APP_TIMEZONE, nightsBetween, parseCalendarDate, toDateOnly } = require(
  src + "/common/utils/dates",
);
const { parseDuration } = require(src + "/common/utils/duration");
const { jsonValueToString } = require(src + "/common/utils/json");
const { runSerializable } = require(src + "/common/utils/serializable");
const { slugify } = require(src + "/common/utils/slug");
const { isUuid } = require(src + "/common/utils/uuid");

test("normalizes timestamps on either side of Tehran midnight and keeps the return day exclusive", () => {
  expect(APP_TIMEZONE).toBe("Asia/Tehran");
  const beforeMidnight = parseCalendarDate("2026-10-08T20:29:59Z");
  const atMidnight = parseCalendarDate("2026-10-08T20:30:00Z");
  expect(beforeMidnight.toISOString()).toBe("2026-10-08T00:00:00.000Z");
  expect(atMidnight.toISOString()).toBe("2026-10-09T00:00:00.000Z");
  expect(parseCalendarDate(" 2026-10-09 ")).toEqual(atMidnight);
  expect(toDateOnly(atMidnight)).toBe("2026-10-09");
  expect(nightsBetween(beforeMidnight, atMidnight)).toBe(1);
  expect(parseCalendarDate("invalid")).toBeNull();
});

test.each([
  ["15m", 900],
  ["7d", 604800],
  ["3600s", 3600],
  ["12", 12],
  ["2h", 7200],
  ["", 17],
  ["1 week", 17],
])("parses duration %j as %d seconds", (input, expected) => {
  expect(parseDuration(input, 17)).toBe(expected);
});

test.each([
  ["f/1.4", "f/1.4"],
  [0, "0"],
  [false, "false"],
  [12n, "12"],
  [null, ""],
  [undefined, ""],
  [{ nested: true }, ""],
  [[2], ""],
  [Symbol("example"), ""],
  [() => 1, ""],
])(
  "formats a specification value using its scalar display contract",
  (value, expected) => {
    expect(jsonValueToString(value)).toBe(expected);
  },
);

test("preserves Persian letters in slugs and falls back for punctuation-only names", () => {
  expect(slugify("  دوربین__Canon -- R6! ")).toBe("دوربین-canon-r6");
  expect(slugify("!!!")).toBe("item");
  expect(slugify("📷", "gear")).toBe("gear");
});

test("only sends UUID-shaped identifiers to UUID filters", () => {
  expect(isUuid("1a813bf4-22ce-4db9-a426-61adbbdcfe5e")).toBe(true);
  expect(isUuid("canon-r6")).toBe(false);
  expect(isUuid(null)).toBe(false);
  expect(isUuid(undefined)).toBe(false);
});

test("retries a write conflict inside a serializable transaction", async () => {
  const tx = { name: "mock transaction" };
  const conflict = new Prisma.PrismaClientKnownRequestError("write conflict", {
    code: "P2034",
    clientVersion: "test",
  });
  const prisma = {
    $transaction: jest
      .fn()
      .mockRejectedValueOnce(conflict)
      .mockImplementation((action) => action(tx)),
  };
  const action = jest.fn().mockResolvedValue("result");

  await expect(runSerializable(prisma, action)).resolves.toBe("result");
  expect(prisma.$transaction.mock.calls).toEqual(
    Array.from({ length: 2 }, () => [
      action,
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    ]),
  );
  expect(action).toHaveBeenCalledTimes(1);
  expect(action).toHaveBeenCalledWith(tx);
});

test.each([
  [
    new Prisma.PrismaClientKnownRequestError("write conflict", {
      code: "P2034",
      clientVersion: "test",
    }),
    3,
  ],
  [new Error("connection closed"), 1],
])("propagates %s after %d transaction attempts", async (error, attempts) => {
  const prisma = { $transaction: jest.fn().mockRejectedValue(error) };
  await expect(runSerializable(prisma, jest.fn())).rejects.toBe(error);
  expect(prisma.$transaction).toHaveBeenCalledTimes(attempts);
});

test("transforms pagination query values and caps page size at 100", async () => {
  const maximum = plainToInstance(PaginationQueryDto, {
    page: "3",
    limit: "100",
  });
  expect(maximum.skip).toBe(200);
  await expect(validate(maximum)).resolves.toEqual([]);
  const invalid = plainToInstance(PaginationQueryDto, {
    page: "0",
    limit: "101",
  });
  expect((await validate(invalid)).map(({ property }) => property)).toEqual([
    "page",
    "limit",
  ]);
});

function contextFor({
  handler = () => {},
  controller = class {},
  request = {},
  response,
} = {}) {
  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  };
}

test("wraps ordinary and paginated results, honors custom messages, and passes raw responses through", async () => {
  class Controller {
    plain() {}
    page() {}
    raw() {}
  }
  const { plain, page, raw } = Controller.prototype;
  ResponseMessage("Listings loaded")(Controller.prototype, "page", {
    value: page,
  });
  RawResponse()(Controller.prototype, "raw", { value: raw });
  const interceptor = new TransformInterceptor(new Reflector());
  const intercept = (handler, value) =>
    lastValueFrom(
      interceptor.intercept(contextFor({ handler, controller: Controller }), {
        handle: () => of(value),
      }),
    );
  const meta = { page: 1, limit: 2, total: 3, totalPages: 2 };
  await expect(intercept(plain, { id: "gear-1" })).resolves.toEqual({
    success: true,
    message: "OK",
    data: { id: "gear-1" },
  });
  await expect(
    intercept(page, new Paginated(["gear-1", "gear-2"], meta)),
  ).resolves.toEqual({
    success: true,
    message: "Listings loaded",
    data: ["gear-1", "gear-2"],
    meta,
  });
  await expect(intercept(raw, "<form></form>")).resolves.toBe("<form></form>");
});

test("returns nested field validation errors in the HTTP error envelope", () => {
  const error = validationExceptionFactory([
    {
      property: "items",
      children: [
        {
          property: "0",
          children: [
            {
              property: "quantity",
              constraints: {
                min: "Use at least one unit",
                integer: "Use a whole number",
              },
            },
          ],
        },
      ],
    },
  ]);
  const response = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const filter = new AllExceptionsFilter();
  filter.catch(error, contextFor({ response }));

  expect(response.status).toHaveBeenCalledWith(400);
  expect(response.json).toHaveBeenCalledWith({
    success: false,
    message: "Use at least one unit Use a whole number",
    errors: {
      "items.0.quantity": ["Use at least one unit", "Use a whole number"],
    },
  });
});

test("logs unexpected errors while returning a generic response", () => {
  const log = jest
    .spyOn(Logger.prototype, "error")
    .mockImplementation(() => {});
  const filter = new AllExceptionsFilter();
  const response = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const context = contextFor({
    response,
    request: { method: "GET", url: "/api/gear" },
  });
  const error = new Error("Internal diagnostics");

  filter.catch(error, context);
  expect(log).toHaveBeenCalledWith("GET /api/gear failed", error.stack);
  expect(response.status).toHaveBeenCalledWith(500);
  expect(response.json).toHaveBeenCalledWith({
    success: false,
    message: "خطای داخلی سرور رخ داد",
  });

  filter.catch(new HttpException("Listing unavailable", 404), context);
  expect(response.status).toHaveBeenLastCalledWith(404);
  expect(response.json).toHaveBeenLastCalledWith({
    success: false,
    message: "Listing unavailable",
  });
});

test.each(["cookie", "bearer header"])(
  "authenticates from the %s and attaches the current user",
  async (source) => {
    const jwt = new JwtService({ secret: "unit-test access key" });
    const principal = {
      id: "user-1",
      email: "customer@example.test",
      name: "Customer",
      role: "CUSTOMER",
    };
    const token = await jwt.signAsync({ sub: principal.id, ...principal });
    const request =
      source === "cookie"
        ? { cookies: { accessToken: token }, headers: {} }
        : { headers: { authorization: `Bearer ${token}` } };
    const context = contextFor({ request });
    await expect(new JwtAuthGuard(jwt).canActivate(context)).resolves.toBe(
      true,
    );
    expect(request.user).toEqual(principal);

    class Controller {
      show() {}
    }
    CurrentUser()(Controller.prototype, "show", 0);
    const metadata = Reflect.getMetadata(
      ROUTE_ARGS_METADATA,
      Controller,
      "show",
    );
    const [{ factory }] = Object.values(metadata);
    expect(factory(undefined, context)).toEqual(principal);
  },
);

test("rejects guests and enforces roles declared on a handler", async () => {
  const authGuard = new JwtAuthGuard(
    new JwtService({ secret: "unit-test access key" }),
  );
  await expect(
    authGuard.canActivate(contextFor({ request: { headers: {} } })),
  ).rejects.toBeInstanceOf(UnauthorizedException);

  class Controller {
    admin() {}
  }
  const handler = Controller.prototype.admin;
  Roles("ADMIN")(Controller.prototype, "admin", { value: handler });
  const roleGuard = new RolesGuard(new Reflector());
  const canActivate = (role) =>
    roleGuard.canActivate(
      contextFor({
        controller: Controller,
        handler,
        request: { user: { role } },
      }),
    );
  expect(canActivate("ADMIN")).toBe(true);
  expect(() => canActivate("CUSTOMER")).toThrow(ForbiddenException);
  expect(roleGuard.canActivate(contextFor())).toBe(true);
});
