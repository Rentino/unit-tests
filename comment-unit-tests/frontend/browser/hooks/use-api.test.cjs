/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn() },
}));
const { createElement: h } = require("react");
const { screen, fireEvent } = require("@testing-library/dom");
const { render, act } = require("../../../support/render.cjs");
const { useApi, useApiList } = require("../../../../src/hooks/useApi");
const { api, ApiRequestError } = require("@/lib/api");

const meta = { page: 2, limit: 3, total: 5, totalPages: 2 };
function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function Probe({ hook, path }) {
  const { data, error, loading, meta, refetch } = hook(path);
  return h(
    "div",
    null,
    h("output", { "data-testid": "data" }, JSON.stringify(data)),
    h("output", { "data-testid": "meta" }, JSON.stringify(meta)),
    h("output", { "data-testid": "loading" }, String(loading)),
    h("output", { "data-testid": "error" }, error || ""),
    h("button", { onClick: refetch }, "Reload"),
  );
}

function shown(field) {
  return screen.getByTestId(field).textContent;
}

beforeEach(() => api.get.mockReset());

describe.each([
  [
    "useApi",
    useApi,
    null,
    { id: "one" },
    { id: "two" },
    { id: "one" },
    { id: "two" },
  ],
  [
    "useApiList",
    useApiList,
    [],
    { data: ["one"], meta },
    { data: ["two"], meta: { ...meta, page: 1 } },
    ["one"],
    ["two"],
  ],
])("%s", (_, hook, empty, first, second, firstData, secondData) => {
  const mount = (path) => render(h(Probe, { hook, path }));

  test("null input is idle and switching to a path starts an API request", async () => {
    api.get.mockResolvedValue(first);
    await mount(null);
    expect(api.get).not.toHaveBeenCalled();
    expect(shown("loading")).toBe("false");
    expect(shown("data")).toBe(JSON.stringify(empty));
    await mount("/first");
    expect(api.get).toHaveBeenCalledWith("/first");
    expect(shown("data")).toBe(JSON.stringify(firstData));
    expect(shown("meta")).toBe(first.meta ? JSON.stringify(first.meta) : "");
    expect(shown("loading")).toBe("false");
  });

  test("reload exposes pending state and replaces the result and pagination metadata", async () => {
    const pending = deferred();
    api.get.mockResolvedValueOnce(first).mockReturnValueOnce(pending.promise);
    await mount("/first");
    expect(shown("data")).toBe(JSON.stringify(firstData));
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Reload" })),
    );
    expect(shown("loading")).toBe("true");
    await act(async () => pending.resolve(second));
    expect(shown("data")).toBe(JSON.stringify(secondData));
    expect(shown("meta")).toBe(second.meta ? JSON.stringify(second.meta) : "");
    expect(shown("error")).toBe("");
    expect(shown("loading")).toBe("false");
    expect(api.get.mock.calls).toEqual([["/first"], ["/first"]]);
  });

  test.each([
    [new ApiRequestError("Please retry", 503), "Please retry"],
    [new TypeError("Network failed"), "Failed to load data"],
  ])(
    "uses the expected error message and clears it on recovery: %s",
    async (failure, message) => {
      api.get.mockRejectedValueOnce(failure).mockResolvedValueOnce(second);
      await mount("/first");
      expect(shown("error")).toBe(message);
      expect(shown("loading")).toBe("false");
      await act(async () =>
        fireEvent.click(screen.getByRole("button", { name: "Reload" })),
      );
      expect(shown("error")).toBe("");
      expect(shown("data")).toBe(JSON.stringify(secondData));
    },
  );

  test.each(["resolve", "reject"])(
    "ignores a stale %s after the path changes",
    async (method) => {
      const pending = deferred();
      api.get
        .mockReturnValueOnce(pending.promise)
        .mockResolvedValueOnce(second);
      await mount("/older");
      await mount("/newer");
      await act(async () =>
        pending[method](
          method === "resolve"
            ? first
            : new ApiRequestError("Stale error", 500),
        ),
      );
      expect(shown("data")).toBe(JSON.stringify(secondData));
      expect(shown("error")).toBe("");
      expect(shown("loading")).toBe("false");
    },
  );

  test("ignores an older request after changing the input to null", async () => {
    const pending = deferred();
    api.get.mockReturnValue(pending.promise);
    await mount("/older");
    await mount(null);
    await act(async () => pending.resolve(first));
    expect(shown("data")).toBe(JSON.stringify(empty));
    expect(shown("loading")).toBe("false");
    expect(api.get).toHaveBeenCalledTimes(1);
  });
});
