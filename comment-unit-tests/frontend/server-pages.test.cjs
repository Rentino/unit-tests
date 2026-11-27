/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { renderToStaticMarkup } = require("react-dom/server");

jest.mock("@/components/navbar", () => ({ Navbar: () => null }));
jest.mock("@/components/footer", () => ({ Footer: () => null }));
jest.mock("@/components/gear/rent-now-card", () => ({
  RentNowCard: () => null,
}));
jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

const HomePage = require("../../src/app/page").default;
const BlogPage = require("../../src/app/blog/page").default;
const BlogPostPage = require("../../src/app/blog/[slug]/page").default;
const GearDetailsPage = require("../../src/app/gear/[slug]/page").default;
const { blogPosts, categories, gearItems } = require("../../src/lib/content");
const { gear } = require("../support/backend-fixtures.cjs");
const { toGearDto } = require("../../backend/src/gear/gear.serializer");

const [demoGear] = gearItems;
const [demoPost] = blogPosts;
const params = (slug) => ({ params: Promise.resolve({ slug }) });
const envelope = (data) =>
  Response.json({ success: true, message: "OK", data });
const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";

beforeEach(() => {
  jest.spyOn(console, "error").mockImplementation(() => {});
});

test("requests homepage gear, categories and public posts and renders their response data", async () => {
  const liveGear = toGearDto({
    ...gear,
    name: "Live Test Camera",
    images: ["/live-camera.jpg"],
  });
  const liveCategory = { ...categories[0], name: "Live Test Category" };
  const livePost = {
    title: "Live Blog Post",
    slug: "live-post",
    excerpt: "Live excerpt",
    publishedAt: "2026-10-08",
  };
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(envelope([liveGear]))
    .mockResolvedValueOnce(envelope([liveCategory]))
    .mockResolvedValueOnce(envelope([livePost]));

  const html = renderToStaticMarkup(await HomePage());
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    `${base}/gear?page=1&limit=6`,
    `${base}/categories`,
    `${base}/blog?page=1&limit=3`,
  ]);
  expect(
    fetch.mock.calls.every(([, options]) => options.next?.revalidate === 60),
  ).toBe(true);
  expect(html).toContain(liveGear.name);
  expect(html).toContain(liveCategory.name);
  expect(html).toContain(livePost.title);
});

test("renders bundled gear, categories and blog links if homepage requests fail", async () => {
  jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Offline"));
  const html = renderToStaticMarkup(await HomePage());
  expect(html).toContain(demoGear.title);
  expect(html).toContain(categories[0].name);
  expect(html).toContain(`/blog/${demoPost.slug}`);
});

test("renders bundled blog posts in the index and slug route when the API is unavailable", async () => {
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(null, { status: 503 }));
  const list = renderToStaticMarkup(await BlogPage());
  expect(list).toContain(`/blog/${demoPost.slug}`);
  const details = renderToStaticMarkup(
    await BlogPostPage(params(demoPost.slug)),
  );
  expect(details).toContain(demoPost.title);
  await expect(BlogPostPage(params("unknown-blog-post"))).rejects.toThrow(
    "NEXT_NOT_FOUND",
  );
});

test("renders the demo listing when gear details are unavailable and returns 404 for unknown slugs", async () => {
  jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Offline"));
  const html = renderToStaticMarkup(
    await GearDetailsPage(params(demoGear.slug)),
  );
  expect(html).toContain(demoGear.title);
  await expect(GearDetailsPage(params("unknown-listing"))).rejects.toThrow(
    "NEXT_NOT_FOUND",
  );
});

test("prefers live gear details over a demo listing with the same slug", async () => {
  const liveGear = toGearDto({
    ...gear,
    slug: demoGear.slug,
    name: "Live Gear Detail",
  });
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(envelope([liveGear]))
    .mockResolvedValueOnce(envelope(liveGear));
  const html = renderToStaticMarkup(
    await GearDetailsPage(params(demoGear.slug)),
  );
  expect(html).toContain(liveGear.name);
  expect(fetch.mock.calls[0][0]).toMatch(/\/gear\?limit=100$/);
  expect(fetch.mock.calls[1][0]).toMatch(/\/gear\/gear-1$/);
});
