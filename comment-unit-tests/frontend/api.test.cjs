/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { api, ApiRequestError } = require("../../src/lib/api");

const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";
const unauthorized = () =>
  Response.json({ message: "Session expired" }, { status: 401 });

test("refreshes an expired access token and retries with the original options", async () => {
  const result = { success: true, message: "OK", data: { id: "gear-1" } };
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(unauthorized())
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json(result));

  await expect(api.post("/rentals", { gearItemId: "gear-1" })).resolves.toEqual(
    result,
  );
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    `${base}/rentals`,
    `${base}/auth/refresh`,
    `${base}/rentals`,
  ]);
  expect(fetch.mock.calls[0][1]).toEqual(fetch.mock.calls[2][1]);
  expect(fetch.mock.calls[0][1]).toMatchObject({
    credentials: "include",
    method: "POST",
    body: '{"gearItemId":"gear-1"}',
  });
  expect(fetch.mock.calls[1][1]).toMatchObject({
    credentials: "include",
    method: "POST",
  });
});

test("shares a single refresh among concurrent expired requests", async () => {
  let releaseRefresh;
  const pendingRefresh = new Promise((resolve) => {
    releaseRefresh = resolve;
  });
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(unauthorized())
    .mockResolvedValueOnce(unauthorized())
    .mockReturnValueOnce(pendingRefresh)
    .mockImplementation(async () => Response.json({ success: true }));

  const requests = [api.get("/users/me"), api.get("/rentals")];
  await new Promise((resolve) => setImmediate(resolve));
  releaseRefresh(new Response(null, { status: 204 }));
  await expect(Promise.all(requests)).resolves.toEqual([
    { success: true },
    { success: true },
  ]);
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith("/auth/refresh")),
  ).toHaveLength(1);
});

test("surfaces the authentication error if refresh fails", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(unauthorized())
    .mockResolvedValueOnce(unauthorized());

  await expect(api.get("/users/me")).rejects.toMatchObject({
    name: "ApiRequestError",
    status: 401,
    message: "Session expired",
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("returns the backend's field-level validation errors to the caller", async () => {
  const errors = { "items.0.quantity": ["At least one unit is required"] };
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      Response.json({ success: false, errors }, { status: 400 }),
    );

  try {
    await api.post("/rentals", { quantity: 0 });
    throw new Error("Expected the API request to reject");
  } catch (error) {
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({
      status: 400,
      message: errors["items.0.quantity"][0],
      errors,
    });
  }
});
