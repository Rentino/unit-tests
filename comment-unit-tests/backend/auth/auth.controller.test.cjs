/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const { AuthController } = require("../../../backend/src/auth/auth.controller");

function setup(environment = "development") {
  const user = { id: "customer-1", role: "CUSTOMER" };
  const response = { user, accessToken: "access", refreshToken: "refresh" };
  const service = Object.fromEntries(
    ["register", "login", "refresh"].map((method) => [
      method,
      jest.fn().mockResolvedValue(response),
    ]),
  );
  service.logout = jest.fn().mockResolvedValue(undefined);
  service.getProfile = jest.fn().mockResolvedValue(user);
  const res = { cookie: jest.fn(), clearCookie: jest.fn() };
  return {
    user,
    service,
    res,
    controller: new AuthController(
      service,
      { accessMaxAgeMs: 1000, refreshMaxAgeMs: 2000 },
      { get: () => environment },
    ),
  };
}

test.each(["register", "login", "refresh"])(
  "%s sets both cookies without exposing the tokens in the body",
  async (method) => {
    const { user, service, res, controller } = setup();
    const dto = { email: "user@example.test", password: "FixturePassword1" };
    const req = { cookies: { refreshToken: "old-refresh" } };
    await expect(
      controller[method](method === "refresh" ? req : dto, res),
    ).resolves.toEqual({ user });
    expect(service[method]).toHaveBeenCalledWith(
      method === "refresh" ? "old-refresh" : dto,
    );
    expect(res.cookie.mock.calls).toEqual([
      [
        "accessToken",
        "access",
        {
          httpOnly: true,
          sameSite: "lax",
          secure: false,
          path: "/",
          maxAge: 1000,
        },
      ],
      [
        "refreshToken",
        "refresh",
        {
          httpOnly: true,
          sameSite: "lax",
          secure: false,
          path: "/",
          maxAge: 2000,
        },
      ],
    ]);
  },
);

test.each([{}, { cookies: {} }, { cookies: { refreshToken: "" } }])(
  "refresh rejects a missing cookie before calling the service %#",
  async (request) => {
    const { service, res, controller } = setup();
    await expect(controller.refresh(request, res)).rejects.toMatchObject({
      status: 401,
    });
    expect(service.refresh).not.toHaveBeenCalled();
    expect(res.cookie).not.toHaveBeenCalled();
  },
);

test.each(["register", "login", "refresh"])(
  "%s forwards the service error and issues no cookies",
  async (method) => {
    const { service, res, controller } = setup();
    const failure = new Error("Service rejected the request");
    service[method].mockRejectedValue(failure);
    await expect(
      controller[method]({ cookies: { refreshToken: "value" } }, res),
    ).rejects.toBe(failure);
    expect(res.cookie).not.toHaveBeenCalled();
  },
);

test.each([
  [{}, undefined],
  [{ cookies: { refreshToken: "old" } }, "old"],
])(
  "logout clears cookies with or without a token %#",
  async (req, expected) => {
    const { service, res, controller } = setup();
    await expect(controller.logout(req, res)).resolves.toBeNull();
    expect(service.logout).toHaveBeenCalledWith(expected);
    expect(res.clearCookie.mock.calls).toEqual([
      ["accessToken", { path: "/" }],
      ["refreshToken", { path: "/" }],
    ]);
  },
);

test("me requests only the authenticated user's profile", async () => {
  const { controller, service, user } = setup();
  await expect(controller.me(user)).resolves.toEqual(user);
  expect(service.getProfile).toHaveBeenCalledWith(user.id);
});

test("google returns the not-implemented response configured by the controller", () => {
  const { controller } = setup();
  expect(() => controller.google()).toThrow(
    expect.objectContaining({ status: 501 }),
  );
});
