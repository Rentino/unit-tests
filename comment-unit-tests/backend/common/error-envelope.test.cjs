/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const { HttpException, Logger } = require("@nestjs/common");
const {
  AllExceptionsFilter,
} = require("../../../backend/src/common/filters/http-exception.filter");
const {
  validationExceptionFactory,
} = require("../../../backend/src/common/pipes/validation-exception.factory");

function responseContext() {
  const response = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  return {
    response,
    host: {
      switchToHttp: () => ({
        getRequest: () => ({ method: "PATCH", url: "/resource" }),
        getResponse: () => response,
      }),
    },
  };
}

test.each([
  ["string", 404, "string", undefined],
  [{ message: ["one", "two"] }, 400, "one two", undefined],
  [
    { message: "Not allowed", errors: { name: ["Required"] } },
    403,
    "Not allowed",
    { name: ["Required"] },
  ],
  [
    { message: 17, errors: "bad shape" },
    409,
    "خطای داخلی سرور رخ داد",
    undefined,
  ],
  [null, 418, "خطای داخلی سرور رخ داد", undefined],
])(
  "renders the expected HTTP error envelope for payload %#",
  (payload, status, message, errors) => {
    const { response, host } = responseContext();
    new AllExceptionsFilter().catch(new HttpException(payload, status), host);
    expect(response.status).toHaveBeenCalledWith(status);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      message,
      ...(errors ? { errors } : {}),
    });
  },
);

test.each(["storage failure", { detail: "internal" }])(
  "unexpected errors return a generic message and are logged %#",
  (error) => {
    const logger = jest
      .spyOn(Logger.prototype, "error")
      .mockImplementation(() => {});
    const { response, host } = responseContext();
    new AllExceptionsFilter().catch(error, host);
    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      message: "خطای داخلی سرور رخ داد",
    });
    expect(logger).toHaveBeenCalledWith(
      "PATCH /resource failed",
      String(error),
    );
  },
);

test.each([[], [{ property: "items", children: [{ property: "0" }] }]])(
  "returns a generic validation message when constraints are absent %#",
  (...args) => {
    const errors = args;
    const exception = validationExceptionFactory(errors);
    expect(exception.getResponse()).toEqual({
      message: "داده‌های ارسالی نامعتبر است",
      errors: {},
    });
  },
);

test("merges constraints for a repeated field and nests child paths", () => {
  const exception = validationExceptionFactory([
    { property: "name", constraints: { minLength: "Too short" } },
    { property: "name", constraints: { isString: "Text required" } },
    {
      property: "items",
      children: [
        {
          property: "0",
          children: [{ property: "id", constraints: { isUUID: "Invalid ID" } }],
        },
      ],
    },
  ]);
  expect(exception.getResponse()).toEqual({
    message: "Too short Text required Invalid ID",
    errors: {
      name: ["Too short", "Text required"],
      "items.0.id": ["Invalid ID"],
    },
  });
});
