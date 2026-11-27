# Rentino comment-driven unit tests

The tests exercise behavior described in active frontend, backend, and demo seed comments. They call the existing functions, services, and React components with fake API responses and Prisma delegates. Section headings, JSX layout labels, and archived tooling are outside the behavior tested here.

## Run

Use Node.js 20.19 or newer with the frontend and backend dependencies installed and the backend Prisma client generated. The test module reuses the backend’s Jest and TypeScript transformer. Its DOM dependencies install in this folder.

From the project root:

```sh
npm ci --prefix comment-unit-tests
node comment-unit-tests/code-reference/run-tests.cjs
```

Add `--coverage` to record whole-suite and per-case coverage. This command runs the standalone suites and the four original backend unit specs. Use `npm --prefix comment-unit-tests test` to run only the standalone module.

Run a single suite by passing its path relative to this folder.

```sh
npm --prefix comment-unit-tests test -- --runTestsByPath backend/rentals-and-payments.test.cjs
```

## Coverage

The expanded suite has 802 cases across 76 suites and measures 93.56% line coverage and 84.44% branch coverage. The [HTML reference](code-reference/output/index.html) links every source module, test case, PDF, and coverage result. The [PDF handbook](code-reference/output/pdf/rentino-handbook.pdf) explains the runner and walks through selected cases. The [progress log](code-reference/PROGRESS.md) records each coverage checkpoint and where to resume.

The original topic overview is below. The generated reference also lists the nested suites for validation, handled errors, successful variations, and retry behavior.

| Behavior                                                                                            | Suites                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Persian digits, Rial/Toman, Jalali dates, labels, category icons, CSS casing, demo dates            | [format](frontend/format.test.cjs), [demo and styles](frontend/demo-and-styles.test.cjs)                                                                                                          |
| Request credentials, access-token refresh, validation and response envelopes, boot configuration    | [API](frontend/api.test.cjs), [common](backend/common.test.cjs), [bootstrap](backend/bootstrap.test.cjs)                                                                                          |
| Registration roles, token rotation, cookie settings, demo sign-in and logout                        | [backend auth](backend/auth.test.cjs), [frontend auth](frontend/browser/auth-and-button.test.cjs)                                                                                                 |
| Booking overlap, lifecycle transitions, stock, payment simulation and checkout response formats     | [rentals and payments](backend/rentals-and-payments.test.cjs), [checkout](frontend/browser/checkout.test.cjs), [order responses](frontend/browser/order-response.test.cjs)                        |
| Catalog serialization, gear archiving, category CRUD, search, pagination, profile and listing forms | [catalog](backend/catalog.test.cjs), [categories](frontend/browser/categories.test.cjs), [gear listing](frontend/browser/gear-listing.test.cjs), [forms](frontend/browser/forms.test.cjs)         |
| Blog publication, dashboard revenue and fixtures, homepage and detail fallbacks, demo seeding       | [dashboard and blog](backend/dashboard-and-blog.test.cjs), [dashboard pages](frontend/browser/dashboards.test.cjs), [server pages](frontend/server-pages.test.cjs), [seed](backend/seed.test.cjs) |

## Existing discrepancies

- Creating and immediately publishing a blog post reads the new ID from the top level of the response. The backend puts it under `data`, so the form requests `/admin/blog/undefined/publish`. The [regression case](frontend/browser/forms.test.cjs) uses Jest’s `test.failing` to record the bug.
- The relative-date example says `۲ روز دیگر`. The Persian formatter with `numeric: "auto"` returns `پس‌فردا` with the tested Node.js runtime.
- The checkout comment refers to Stripe. The backend serves a simulated gateway, and the frontend follows the redirect URL returned by the API.
