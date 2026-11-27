/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/components/navbar", () => ({ Navbar: () => null }));
jest.mock("@/components/footer", () => ({ Footer: () => null }));

const { renderToStaticMarkup } = require("react-dom/server");
const Home = require("@/app/page").default;
const { blogPosts, categories, gearItems } = require("@/lib/content");
const { formatNumber } = require("@/lib/format");

const category = { ...categories[0], name: "Live Camera Category" };
const gear = {
  id: "current-gear",
  slug: "current-gear",
  name: "Live Film Camera",
  category,
  categoryId: category.id,
  description: "Live gear description",
  images: ["/camera.jpg"],
  availableStock: 2,
  pricePerDay: "500000",
};
const post = {
  id: "current-post",
  slug: "current-post",
  title: "Live Camera Blog",
};
const reply = (data, meta) => Response.json({ data, meta });

beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));

test.each([
  [
    "a null row alongside valid gear",
    [null, gear],
    gear.name,
    formatNumber(61),
  ],
  [
    "a null row as the only gear",
    [null],
    gearItems[0].title,
    formatNumber(gearItems.length),
  ],
])(
  "presents a usable catalog after receiving %s",
  async (_, rows, title, count) => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(reply(rows, { total: 61 }))
      .mockResolvedValueOnce(reply([category]))
      .mockResolvedValueOnce(reply([post]));

    const html = renderToStaticMarkup(await Home());
    expect(html).toContain(title);
    expect(html).toContain(category.name);
    expect(html).toContain(post.title);
    expect(html).toContain(count);
    expect(console.error).toHaveBeenCalledWith(
      "Failed to transform gear:",
      expect.any(TypeError),
    );
  },
);

test.each([
  [
    "unavailable gear",
    () => new Response(null, { status: 503 }),
    () => reply([category]),
    () => reply([post]),
    [gearItems[0].title, category.name, post.title],
  ],
  [
    "malformed categories and empty posts",
    () => reply([gear]),
    () => reply({}),
    () => reply([]),
    [gear.name, categories[0].name, blogPosts[0].title],
  ],
  [
    "invalid blog JSON",
    () => reply([gear]),
    () => reply([category]),
    () => new Response("invalid"),
    [gear.name, category.name, blogPosts[0].title],
  ],
])(
  "uses the appropriate section-level fallback with %s",
  async (_, gearReply, categoryReply, postReply, labels) => {
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(gearReply())
      .mockResolvedValueOnce(categoryReply())
      .mockResolvedValueOnce(postReply());

    const html = renderToStaticMarkup(await Home());
    for (const label of labels) expect(html).toContain(label);
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      expect.stringMatching(/\/gear$/),
      expect.stringMatching(/\/categories$/),
      expect.stringMatching(/\/blog$/),
    ]);
  },
);
