/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const {
  JwtAuthGuard,
} = require("../../../backend/src/common/guards/jwt-auth.guard");

const identity = {
  sub: "member-3",
  name: "Member",
  email: "member@example.org",
  role: "CUSTOMER",
};
const contextFor = (request) => ({
  switchToHttp: () => ({ getRequest: () => request }),
});

test.each([
  [
    "cookie preferred to header",
    {
      cookies: { accessToken: "cookie-token" },
      headers: { authorization: "Bearer fallback" },
    },
    "cookie-token",
  ],
  [
    "header with no cookie",
    { headers: { authorization: "Bearer header-token" } },
    "header-token",
  ],
  [
    "header with an empty cookie",
    {
      cookies: { accessToken: "" },
      headers: { authorization: "Bearer header-token" },
    },
    "header-token",
  ],
])("attaches the verified principal for %s", async (_, source, token) => {
  const request = { ...source };
  const verifyAsync = jest.fn().mockResolvedValueOnce(identity);
  const guard = new JwtAuthGuard({ verifyAsync });
  await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
  expect(verifyAsync).toHaveBeenCalledWith(token);
  expect(request.user).toEqual({
    id: identity.sub,
    name: identity.name,
    email: identity.email,
    role: identity.role,
  });
});

test.each([
  ["an absent authorization value", undefined],
  ["a different authorization scheme", "Basic sample"],
  ["an empty Bearer value", "Bearer "],
])("rejects %s without asking the verifier", async (_, authorization) => {
  const request = { headers: { authorization } };
  const verifyAsync = jest.fn();
  const guard = new JwtAuthGuard({ verifyAsync });
  await expect(guard.canActivate(contextFor(request))).rejects.toMatchObject({
    status: 401,
    message: "برای دسترسی به این بخش باید وارد شوید",
  });
  expect(verifyAsync).not.toHaveBeenCalled();
  expect(request.user).toBeUndefined();
});

test.each([
  [
    "expired cookie",
    {
      cookies: { accessToken: "past-token" },
      headers: { authorization: "Bearer fallback" },
    },
    "past-token",
    new Error("Expired"),
  ],
  [
    "invalid header",
    { headers: { authorization: "Bearer unreadable" } },
    "unreadable",
    new Error("Invalid signature"),
  ],
])(
  "returns the public session error for a rejected %s",
  async (_, source, token, failure) => {
    const request = { ...source };
    const verifyAsync = jest.fn().mockRejectedValueOnce(failure);
    const guard = new JwtAuthGuard({ verifyAsync });
    await expect(guard.canActivate(contextFor(request))).rejects.toMatchObject({
      status: 401,
      message: "نشست شما منقضی شده است",
    });
    expect(verifyAsync.mock.calls).toEqual([[token]]);
    expect(request.user).toBeUndefined();
  },
);
