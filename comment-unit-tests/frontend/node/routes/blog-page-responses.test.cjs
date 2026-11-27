/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/components/navbar", () => ({ Navbar: () => null }));
jest.mock("@/components/footer", () => ({ Footer: () => null }));
jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

const { renderToStaticMarkup } = require("react-dom/server");
const BlogIndex = require("@/app/blog/page").default;
const BlogArticle = require("@/app/blog/[slug]/page").default;
const { blogPosts } = require("@/lib/content");

const demo = blogPosts[0];
const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";
const openArticle = (slug) =>
  BlogArticle({ params: Promise.resolve({ slug }) });
const live = {
  id: "post-id",
  slug: "new guide",
  title: "Film lighting",
  excerpt: "Guide excerpt",
  category: "Lighting",
  author: { name: "Roya" },
  createdAt: "2026-07-01",
  content: "Set the key light.",
  coverImage: "/lighting.jpg",
};

let fetch;
beforeEach(() => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  fetch = jest.spyOn(globalThis, "fetch");
});

test.each([
  ["full entry", live, ["Roya", "Lighting", live.excerpt, live.title]],
  [
    "title only",
    { id: "minimal", slug: "minimal", title: "Minimal title" },
    ["Minimal title"],
  ],
])("renders a live index with a %s", async (_, post, content) => {
  fetch.mockResolvedValueOnce(Response.json({ success: true, data: [post] }));
  const html = renderToStaticMarkup(await BlogIndex());
  expect(fetch).toHaveBeenCalledWith(base + "/blog", {
    next: { revalidate: 60 },
  });
  for (const phrase of content) expect(html).toContain(phrase);
  expect(html).toContain("/blog/" + post.slug);
  expect(html).not.toContain(demo.title);
});

test.each([
  [
    "unsuccessful envelope",
    () => Response.json({ success: false, data: [live] }),
  ],
  [
    "object in place of an array",
    () => Response.json({ success: true, data: live }),
  ],
  ["empty posts", () => Response.json({ success: true, data: [] })],
  ["invalid JSON", () => new Response("not JSON")],
])("renders the demo index for %s", async (_, response) => {
  fetch.mockResolvedValueOnce(response());
  const html = renderToStaticMarkup(await BlogIndex());
  expect(html).toContain(demo.title);
  expect(html).not.toContain(live.title);
});

test.each([
  [
    "with details",
    live,
    [live.content, live.coverImage, live.author.name, live.createdAt],
  ],
  [
    "without body or metadata",
    { id: "minimal", title: "Minimal article" },
    ["این نوشته هنوز محتوایی ندارد."],
  ],
])(
  "renders an article %s and encodes its slug in the fetch",
  async (_, post, content) => {
    fetch.mockResolvedValueOnce(Response.json({ success: true, data: post }));
    const html = renderToStaticMarkup(await openArticle(live.slug));
    expect(fetch).toHaveBeenCalledWith(base + "/blog/new%20guide", {
      cache: "no-store",
    });
    expect(html).toContain(post.title);
    for (const phrase of content) expect(html).toContain(phrase);
  },
);

test.each([
  ["404", () => Promise.resolve(new Response(null, { status: 404 }))],
  [
    "missing article data",
    () => Promise.resolve(Response.json({ success: true })),
  ],
  ["invalid JSON", () => Promise.resolve(new Response("invalid JSON"))],
  ["network failure", () => Promise.reject(new TypeError("Offline"))],
])(
  "uses the demo slug and signals not found for an unknown slug after %s",
  async (_, respond) => {
    fetch.mockImplementation(respond);
    expect(renderToStaticMarkup(await openArticle(demo.slug))).toContain(
      demo.title,
    );
    await expect(openArticle("no-matching-article")).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  },
);
