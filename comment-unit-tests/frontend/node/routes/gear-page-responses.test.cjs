/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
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

const { renderToStaticMarkup } = require("react-dom/server");
const GearDetails = require("@/app/gear/[slug]/page").default;
const { gearItems } = require("@/lib/content");

const demo = gearItems[0];
const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";
const live = {
  id: "live-camera",
  slug: demo.slug,
  name: "Borrowable DSLM",
  description: "Camera details",
  images: ["/camera.jpg"],
  availableStock: 1,
  stock: 1,
  categoryId: "cameras",
  pricePerDay: "150000",
  avgRating: 4.2,
  reviewCount: 2,
};
const response = (data) => Response.json({ data });
const openGear = (slug = demo.slug) =>
  GearDetails({ params: Promise.resolve({ slug }) });

test.each([
  [
    "populated related gear and reviews",
    {
      related: [
        { ...live, id: "second-item", slug: "second", name: "Related Lens" },
      ],
      reviews: [
        {
          id: "review-1",
          rating: 5,
          comment: "Excellent body",
          customer: { name: "Nila" },
        },
        { id: "review-2", rating: 3, comment: "Other review" },
      ],
    },
    ["Related Lens", "Excellent body", "Nila", "Other review"],
  ],
  ["empty optional collections", {}, ["Camera details"]],
])("renders live details with %s", async (_, fields, displayed) => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(response([live]))
    .mockResolvedValueOnce(response({ ...live, ...fields }));
  const html = renderToStaticMarkup(await openGear());
  expect(fetch.mock.calls).toEqual([
    [base + "/gear?limit=100", { cache: "no-store" }],
    [base + "/gear/live-camera", { cache: "no-store" }],
  ]);
  expect(html).toContain(live.name);
  for (const phrase of displayed) expect(html).toContain(phrase);
  expect(html).not.toContain(demo.title);
});

test.each([
  ["failed listing request", () => [new Response(null, { status: 503 })]],
  ["no matching slug", () => [response([{ ...live, slug: "different" }])]],
  ["invalid list payload", () => [response(null)]],
  [
    "failed detail request",
    () => [response([live]), new Response(null, { status: 404 })],
  ],
  ["invalid detail payload", () => [response([live]), response(null)]],
])("uses the bundled listing after a %s", async (_, responses) => {
  const queue = responses();
  const fetch = jest.spyOn(globalThis, "fetch");
  for (const result of queue) fetch.mockResolvedValueOnce(result);
  expect(renderToStaticMarkup(await openGear())).toContain(demo.title);
  expect(fetch).toHaveBeenCalledTimes(queue.length);
  if (queue.length === 2)
    expect(fetch.mock.calls[1][0]).toBe(base + "/gear/live-camera");
});
