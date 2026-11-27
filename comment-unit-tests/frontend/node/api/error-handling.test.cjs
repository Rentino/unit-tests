/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const { api, ApiRequestError } = require("../../../../src/lib/api");

const json = (data, status = 200) => Response.json(data, { status });
const expired = () => json({ message: "Session expired" }, 401);

test.each([
  ["get", "GET", undefined],
  ["delete", "DELETE", undefined],
  ["put", "PUT", { name: "Camera", quantity: 2 }],
  ["patch", "PATCH", null],
  ["post", "POST", false],
])(
  "%s forwards %s, request options, and the appropriate JSON body",
  async (method, httpMethod, data) => {
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(json({ data: { id: "fixture" } }));
    const options = {
      signal: new AbortController().signal,
      headers: { "X-Request-Id": "unit" },
      auth: false,
      credentials: "omit",
    };
    const args = ["get", "delete"].includes(method)
      ? ["/resource", options]
      : ["/resource", data, options];
    await expect(api[method](...args)).resolves.toEqual({
      data: { id: "fixture" },
    });
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/resource$/), {
      signal: options.signal,
      method: httpMethod,
      credentials: "include",
      headers: { "Content-Type": "application/json", "X-Request-Id": "unit" },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  },
);

test.each([
  [
    "validation details",
    {
      details: [
        { message: "Name is required" },
        { message: "Choose a category" },
      ],
      errors: { name: ["Field error"] },
      message: "General",
    },
    "Name is required Choose a category",
  ],
  [
    "multiple fields",
    { errors: { name: ["Required"], endDate: ["Missing", "Invalid"] } },
    "Required Missing Invalid",
  ],
  ["server message", { message: "The record changed" }, "The record changed"],
  ["empty JSON", {}, "Request failed with status 422"],
])("uses %s for the client error", async (_, data, message) => {
  jest.spyOn(globalThis, "fetch").mockResolvedValue(json(data, 422));
  const result = api.put("/resource", {});
  await expect(result).rejects.toBeInstanceOf(ApiRequestError);
  await expect(result).rejects.toMatchObject({
    status: 422,
    name: "ApiRequestError",
    message,
    errors: data.errors,
  });
});

test.each([
  ["empty 204", () => new Response(null, { status: 204 }), null],
  ["plain text OK", () => new Response("hello", { status: 200 }), null],
  [
    "malformed JSON OK",
    () =>
      new Response("{", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    null,
  ],
])("returns null for %s", async (_, response, outcome) => {
  jest.spyOn(globalThis, "fetch").mockResolvedValue(response());
  await expect(api.get("/resource")).resolves.toBe(outcome);
});

test.each([
  ["non-JSON error", () => new Response("Unavailable", { status: 503 })],
  [
    "malformed JSON error",
    () =>
      new Response("{", {
        status: 503,
        headers: { "Content-Type": "application/json" },
      }),
  ],
])("assigns a fallback error to a %s", async (_, response) => {
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(response());
  await expect(api.get("/resource")).rejects.toMatchObject({
    status: 503,
    message: "Request failed with status 503",
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("a direct refresh 401 does not start an additional refresh", async () => {
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(expired());
  await expect(api.post("/auth/refresh")).rejects.toMatchObject({
    status: 401,
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("an unsuccessful retried request does not refresh again", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(expired())
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(json({ message: "Account disabled" }, 401));
  await expect(api.get("/resource")).rejects.toMatchObject({
    status: 401,
    message: "Account disabled",
  });
  expect(
    fetch.mock.calls.map(([url]) => new URL(url).pathname.split("/").at(-1)),
  ).toEqual(["resource", "refresh", "resource"]);
});

test("network failure during refresh keeps the original response and allows a later refresh", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(expired())
    .mockRejectedValueOnce(new TypeError("Network failure"))
    .mockResolvedValueOnce(expired())
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(json({ data: "recovered" }));
  await expect(api.get("/resource")).rejects.toMatchObject({
    status: 401,
    message: "Session expired",
  });
  await expect(api.get("/resource")).resolves.toEqual({ data: "recovered" });
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith("/auth/refresh")),
  ).toHaveLength(2);
});

test.each([
  new TypeError("Service unavailable"),
  new DOMException("Request aborted", "AbortError"),
])(
  "initial fetch rejection propagates without refresh: %s",
  async (failure) => {
    const fetch = jest.spyOn(globalThis, "fetch").mockRejectedValue(failure);
    await expect(api.get("/resource")).rejects.toBe(failure);
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);
