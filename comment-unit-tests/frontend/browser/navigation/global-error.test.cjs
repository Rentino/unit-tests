/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const GlobalError = require("@/app/error").default;
const { act, render } = require("../../../support/render.cjs");

test.each([undefined, "ref-239"])(
  "logs and recovers from the route error with digest %p",
  async (digest) => {
    const error = Object.assign(new Error("Unexpected route error"), {
      digest,
    });
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    const reset = jest.fn();
    await render(h(GlobalError, { error, reset }));

    expect(screen.getByRole("heading", { name: "مشکلی پیش آمد" })).toBeTruthy();
    expect(screen.queryByText(/کد مرجع/)).toBe(
      digest ? screen.getByText(digest).parentElement : null,
    );
    expect(
      screen.getByRole("link", { name: "بازگشت به خانه" }).getAttribute("href"),
    ).toBe("/");
    expect(
      screen
        .getByRole("link", { name: "تماس با پشتیبانی" })
        .getAttribute("href"),
    ).toBe("/contact");
    expect(log).toHaveBeenCalledWith(error);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
    });
    expect(reset).toHaveBeenCalledTimes(1);
  },
);
