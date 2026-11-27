/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const { PaginationControls } = require("@/components/ui/pagination-controls");
const { formatNumber } = require("@/lib/format");
const { act, render } = require("../../../support/render.cjs");

test.each([0, 1])(
  "hides navigation when there are %i pages",
  async (totalPages) => {
    await render(
      h(PaginationControls, { page: 1, totalPages, onPageChange: jest.fn() }),
    );
    expect(screen.queryByRole("navigation")).toBeNull();
  },
);

test.each([
  [1, 10, [1, 2, 10], 1, [2]],
  [5, 10, [1, 4, 5, 6, 10], 2, [4, 6]],
  [10, 10, [1, 9, 10], 1, [9]],
  [2, 3, [1, 2, 3], 0, [1, 3]],
])(
  "renders and navigates from page %i of %i",
  async (page, totalPages, pages, gaps, adjacent) => {
    const onPageChange = jest.fn();
    await render(h(PaginationControls, { page, totalPages, onPageChange }));
    const nav = within(screen.getByRole("navigation", { name: "صفحه‌بندی" }));
    const buttons = nav.getAllByRole("button");
    const previous = nav.getByRole("button", { name: "صفحه قبلی" });
    const next = nav.getByRole("button", { name: "صفحه بعدی" });

    expect(buttons.slice(1, -1).map((button) => button.textContent)).toEqual(
      pages.map(formatNumber),
    );
    expect(nav.queryAllByText("…")).toHaveLength(gaps);
    expect(
      buttons.filter(
        (button) => button.getAttribute("aria-current") === "page",
      ),
    ).toEqual([nav.getByRole("button", { name: formatNumber(page) })]);
    expect(previous.disabled).toBe(page === 1);
    expect(next.disabled).toBe(page === totalPages);
    await act(async () => {
      fireEvent.click(previous);
      fireEvent.click(next);
      fireEvent.click(
        nav.getByRole("button", { name: formatNumber(totalPages) }),
      );
    });
    expect(onPageChange.mock.calls).toEqual(
      [...adjacent, totalPages].map((target) => [target]),
    );
  },
);
