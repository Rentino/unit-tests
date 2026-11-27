const workflows = [
  {
    title: "Session refresh",
    source: "src/lib/api.ts",
    description:
      "The client sends cookies with requests and interprets the API envelope. An eligible 401 starts or joins a shared refresh. A successful refresh retries the original request once with its options. Failed refresh, a second 401, or a public request follows the normal error path.",
    scenarios: [
      {
        suite: "comment-unit-tests/frontend/api.test.cjs",
        match: new RegExp("^refreshes an expired"),
        path: "Expired session followed by successful refresh",
        how: "Queue a 401, a successful refresh, and a successful retry. Assert the request order, reused options, and the retried response.",
      },
      {
        suite: "comment-unit-tests/frontend/api.test.cjs",
        match: new RegExp("^shares a single refresh"),
        path: "Concurrent expiration",
        how: "Start two protected requests with expired sessions. Hold refresh pending so both requests can join it, then check that they share one refresh.",
      },
      {
        suite: "comment-unit-tests/frontend/node/api/error-handling.test.cjs",
        match: new RegExp("^an unsuccessful retried"),
        path: "Retry also returns 401",
        how: "Return a 401 after the refresh succeeds. Assert exactly the original call, refresh call, and one retry, followed by the returned error.",
      },
      {
        suite: "comment-unit-tests/frontend/node/api/error-handling.test.cjs",
        match: new RegExp("^assigns a fallback error"),
        path: "Non-JSON or malformed error response",
        how: "Return text or malformed JSON with status 503. Assert the fallback error message and that the request runs once.",
      },
    ],
  },
  {
    title: "Authentication and session verification",
    source: "backend/src/auth/auth.service.ts",
    description:
      "The service normalizes account input, validates credentials and user status, and creates a public session only when the account is eligible. The request guard extracts a token, verifies it, and attaches the authenticated principal for later handlers.",
    scenarios: [
      {
        suite: "comment-unit-tests/backend/auth/auth.service.test.cjs",
        match: new RegExp("^register normalizes"),
        path: "Valid customer and provider registrations",
        how: "Use fake user storage, password hashing, and token issuance. Check normalized fields, the accepted role, and session creation.",
      },
      {
        suite: "comment-unit-tests/backend/auth/auth.service.test.cjs",
        match: new RegExp("^login rejects (unknown|wrong)"),
        path: "Unknown account or wrong password",
        how: "Change the stored account or comparison result and check that the client receives a rejection and no tokens are issued.",
      },
      {
        suite: "comment-unit-tests/backend/auth/jwt-guard.test.cjs",
        match: new RegExp("^returns the public session error"),
        path: "Verifier rejects an expired cookie or invalid header",
        how: "Supply a fake verifier that rejects. Assert 401, the public message, and the absence of an attached user.",
        source: "backend/src/common/guards/jwt-auth.guard.ts",
      },
    ],
  },
  {
    title: "Rental creation and availability",
    source: "backend/src/rentals/rentals.service.ts",
    description:
      "The service normalizes rental dates and listing IDs, validates the order, and checks each listing against overlapping reservations. It computes subtotals from nights, daily price, and quantity, then writes the order in a transaction.",
    scenarios: [
      {
        suite: "comment-unit-tests/backend/rentals/rentals.service.test.cjs",
        match: new RegExp("^create rejects (an invalid|an earlier)"),
        path: "Invalid dates or reversed range",
        how: "Vary the dates and assert the appropriate 400 message before the transaction is called.",
      },
      {
        suite: "comment-unit-tests/backend/rentals/rentals.service.test.cjs",
        match: new RegExp("^create (uses a legacy|honors explicit)"),
        path: "Legacy ID, default quantity, and multiple items",
        how: "Supply deterministic listings. Compare persisted quantities, subtotals, total amount, and normalized notes.",
      },
      {
        suite: "comment-unit-tests/backend/rentals-and-payments.test.cjs",
        match: new RegExp("^checks stock against the summed"),
        path: "Capacity boundary",
        how: "Mock four occupied units against five available. A request for one succeeds. A request for two rejects without creating an order.",
      },
    ],
  },
  {
    title: "Payment settlement",
    source: "backend/src/payments/payments.service.ts",
    description:
      "The service looks up the payment and order, checks who can settle it, and applies the allowed rental transition inside a transaction. Settlement updates the payment, the rental, and displayed availability. A repeated successful callback returns the existing result.",
    scenarios: [
      {
        suite: "comment-unit-tests/backend/payments/payments.service.test.cjs",
        match: new RegExp("^settles a (PLACED|CONFIRMED)"),
        path: "First settlement and repeat callback",
        how: "Use fake Prisma delegates for both eligible rental states. Inspect payment, rental and availability writes, then check that retry adds no writes.",
      },
      {
        suite: "comment-unit-tests/backend/payments/payments.service.test.cjs",
        match: new RegExp("^complete refuses (another|failed|pending)"),
        path: "Ineligible payment or order",
        how: "Vary ownership, payment status, and terminal rental states. Assert rejection and no writes.",
      },
    ],
  },
  {
    title: "Review eligibility",
    source: "backend/src/reviews/reviews.service.ts",
    description:
      "The service resolves the listing ID, verifies that the customer has an eligible rental, and checks for an existing review. A successful write refreshes the listing rating before returning the public review.",
    scenarios: [
      {
        suite: "comment-unit-tests/backend/reviews/reviews.service.test.cjs",
        match: new RegExp("^rejects (unknown|no eligible|duplicate)"),
        path: "Missing listing, no eligible rental, or duplicate",
        how: "Change the fake listing, rental, and previous review results. Check the resulting errors and that review creation is untouched.",
      },
      {
        suite: "comment-unit-tests/backend/reviews/reviews.service.test.cjs",
        match: new RegExp("^creates an eligible review"),
        path: "Accepted ID shapes",
        how: "Provide the canonical or compatibility ID fields. Check the created record, response fields, and update to the aggregate rating.",
      },
    ],
  },
  {
    title: "Catalog queries and unavailable data",
    source: "backend/src/gear/gear.service.ts",
    description:
      "The backend builds filters and ordering from the gear query, resolves categories, and returns a serialized page. The public catalog loads listings and categories, applies local filters and sorting, and uses bundled listings when the gear response is unusable.",
    scenarios: [
      {
        suite: "comment-unit-tests/backend/gear/gear.service.test.cjs",
        match: new RegExp("^returns an empty page"),
        path: "Unknown category",
        how: "Make the category lookup miss and assert an empty page without a subsequent gear list query.",
      },
      {
        suite: "comment-unit-tests/backend/gear/gear.service.test.cjs",
        match: new RegExp("^maps sort (price-asc|price-desc|rating)"),
        path: "Supported sort choices",
        how: "Assert the exact Prisma ordering and pagination metadata for different sort parameters.",
      },
      {
        suite:
          "comment-unit-tests/frontend/browser/gear/catalog-responses.test.cjs",
        match: new RegExp("^uses demo gear"),
        path: "Missing or malformed listing data",
        how: "Mount the catalog with invalid API responses and compare rendered listings and category choices with bundled data.",
        source: "src/app/gear/page.tsx",
      },
      {
        suite:
          "comment-unit-tests/frontend/browser/gear/catalog-responses.test.cjs",
        match: new RegExp("^retains live listings"),
        path: "Only the category response is unusable",
        how: "Return live gear and invalid categories. The test checks that gear stays visible and the category dropdown keeps its default option.",
        source: "src/app/gear/page.tsx",
      },
    ],
  },
  {
    title: "Hooks and stale responses",
    source: "src/hooks/useApi.tsx",
    description:
      "The hooks expose loading, data, error, and refetch state. Cleanup invalidates earlier calls after the endpoint changes. The list hook also retains pagination metadata from its response.",
    scenarios: [
      {
        suite: "comment-unit-tests/frontend/browser/hooks/use-api.test.cjs",
        match: new RegExp("^useApi(List)? null input"),
        path: "Idle hook with no endpoint",
        how: "Start with a null path and verify the idle state. Rerender with a real path and check the request and received value.",
      },
      {
        suite: "comment-unit-tests/frontend/browser/hooks/use-api.test.cjs",
        match: new RegExp("^useApi(List)? ignores a stale"),
        path: "Late success or failure from an old request",
        how: "Use controlled promises and change paths before resolving or rejecting the old request. Assert that the new data and error state survive.",
      },
      {
        suite: "comment-unit-tests/frontend/browser/hooks/use-api.test.cjs",
        match: new RegExp("^useApi(List)? uses the expected error"),
        path: "API and generic failures followed by recovery",
        how: "Reject with an API or generic error. Assert the displayed error, refetch, and verify that the replacement data clears it.",
      },
    ],
  },
  {
    title: "Dashboard route decisions",
    source: "src/app/dashboard/layout.tsx",
    description:
      "The layout waits for auth to settle. It sends a guest to login with the return path, renders the allowed role’s dashboard, and sends a mismatched role to its own dashboard.",
    scenarios: [
      {
        suite:
          "comment-unit-tests/frontend/browser/dashboard/dashboard-layout.test.cjs",
        match: new RegExp("^waits for auth"),
        path: "Session still loading",
        how: "Return a loading auth state. Check the pending UI, hidden private content, and absence of a router replacement.",
      },
      {
        suite:
          "comment-unit-tests/frontend/browser/dashboard/dashboard-layout.test.cjs",
        match: new RegExp("^visiting /dashboard/customer"),
        path: "Guest visit",
        how: "Supply a guest and inspect the encoded return path passed to the mocked router.",
      },
      {
        suite:
          "comment-unit-tests/frontend/browser/dashboard/dashboard-layout.test.cjs",
        match: new RegExp("^shows /dashboard/provider"),
        path: "Role matches the URL",
        how: "Use a provider session on a provider route and assert that private content renders without a redirect.",
      },
      {
        suite:
          "comment-unit-tests/frontend/browser/dashboard/dashboard-layout.test.cjs",
        match: new RegExp("^routes visitors from /dashboard/customer"),
        path: "Role mismatch",
        how: "Use a provider session on a customer route. Assert replacement with the provider dashboard URL.",
      },
    ],
  },
  {
    title: "Checkout response handling",
    source: "src/app/dashboard/customer/orders/[id]/pay/page.tsx",
    description:
      "Checkout resolves a rental from response data or a matching bundled ID, summarizes its equipment, and lets the user select a payment method. The payment response must contain a redirect URL. An unsuccessful call displays an error and enables retry.",
    scenarios: [
      {
        suite:
          "comment-unit-tests/frontend/browser/orders/checkout-summary.test.cjs",
        match: new RegExp("^summarizes a rental with (one|two|no)"),
        path: "Equipment variations and payment selection",
        how: "Mount with different item shapes and check the gear description, optional image, and disabled/enabled payment action.",
      },
      {
        suite:
          "comment-unit-tests/frontend/browser/orders/checkout-summary.test.cjs",
        match: new RegExp("^uses the demo by ID"),
        path: "Bundled match or missing order",
        how: "Return missing or malformed order data. Assert that the bundled ID loads and an unknown ID hits the Next.js not-found boundary.",
      },
      {
        suite:
          "comment-unit-tests/frontend/browser/orders/checkout-summary.test.cjs",
        match: new RegExp("^keeps checkout available"),
        path: "Malformed payment response",
        how: "Supply malformed payment payloads, verify the displayed error and the enabled retry, then return a local hash URL and check navigation.",
      },
    ],
  },
  {
    title: "Blog publication and the known regression",
    source: "src/components/dashboard/BlogForm.tsx",
    description:
      "The same form creates drafts and edits existing posts. Publishing persists the content first and then PATCHes the publication endpoint. A create response can put its new ID inside the response envelope, which the current form fails to read.",
    scenarios: [
      {
        suite: "comment-unit-tests/frontend/browser/forms.test.cjs",
        match: new RegExp("^persists an existing post"),
        path: "Save edited post before publish",
        how: "Fill the real form, click publish, and assert that the edit call completes before the PATCH to the existing ID.",
      },
      {
        suite:
          "comment-unit-tests/frontend/browser/forms/blog-form-errors.test.cjs",
        match: new RegExp("^reports failures while publishing"),
        path: "Publish failure and restored action",
        how: "Make the publish PATCH fail after persistence. Check error feedback, that navigation did not run, and that the publish control is enabled.",
      },
      {
        suite: "comment-unit-tests/frontend/browser/forms.test.cjs",
        match: new RegExp("^publishes a new post"),
        path: "Create response wraps the ID",
        how: "Return an enveloped ID and expect the publish URL to use it. Jest records the current application result as an expected failure.",
      },
    ],
  },
  {
    title: "Customer and admin dashboards",
    source: "src/app/dashboard/customer/page.tsx",
    description:
      "The customer overview loads rentals and payments, computes totals and upcoming dates, and renders actions by rental status. The admin user list uses filters and local pagination and only changes a row’s status after a successful request.",
    scenarios: [
      {
        suite:
          "comment-unit-tests/frontend/browser/dashboard/customer-overview.test.cjs",
        match: new RegExp("^counts active rentals"),
        path: "Live data and derived values",
        how: "Return mixed rental and payment statuses. Compare counts, total spend, the earliest eligible rental, and visible actions.",
      },
      {
        suite:
          "comment-unit-tests/frontend/browser/dashboard/customer-overview.test.cjs",
        match: new RegExp("^falls back on both"),
        path: "Either request fails",
        how: "Reject each endpoint in a separate row. Check that the bundled rentals and payments render.",
      },
      {
        suite: "comment-unit-tests/frontend/browser/admin/users.test.cjs",
        match: new RegExp("^keeps the previous status"),
        path: "Status update fails and then succeeds",
        how: "Reject the first PATCH and check the prior status and error feedback. Retry and assert that the correct row changes.",
        source: "src/app/dashboard/admin/users/page.tsx",
      },
    ],
  },
];

const methods = [
  [
    "Jest and ts-jest",
    "Jest runs isolated cases and parameterized rows. ts-jest transforms imported TypeScript and TSX, including Nest decorators. Jest spies, fake timers, and mock call assertions control inputs and verify side effects.",
  ],
  [
    "React, jsdom, and DOM Testing Library",
    "Browser suites mount real React components in jsdom. React act flushes updates. DOM Testing Library queries accessible elements and dispatches events. API clients, the router, or layout-dependent widgets are mocked when the test needs that boundary.",
  ],
  [
    "React DOM Server",
    "Public page suites await the page function with mocked fetch responses and render its returned tree using renderToStaticMarkup. This exercises data selection and markup without running the Next.js routing pipeline.",
  ],
  [
    "Nest and Prisma",
    "Unit tests call controllers, services, validators, and guards directly. Fake Prisma delegates record database queries and writes. Fake transactions invoke callbacks with controlled data so cases can check which writes an operation attempts and how it reacts to failures.",
  ],
  [
    "class-transformer and class-validator",
    "DTO tests create real class instances from supplied values and run the declared validators. Assertions check transformed fields or the expected constraint keys, including nested item errors.",
  ],
  [
    "Babel and Istanbul",
    "Jest instruments transformed code and remaps counters to TypeScript. Branch evidence combines full-run counts with counter changes during each test and its hooks. An operand count means evaluation of that operand. An aggregate-only hit has no recorded case witness.",
  ],
];

const purposes = {
  "src/app/about/page.tsx":
    "Displays Rentino’s purpose and values as a public informational route.",
  "src/app/help/page.tsx":
    "Lists common questions in an expandable help section and links to support for further assistance.",
  "src/app/how-it-works/page.tsx":
    "Explains the renter and provider workflows in separate steps and links to browsing listings or creating an account.",
  "src/app/contact/page.tsx":
    "Validates the name, email, and message with React Hook Form and Zod. A timed local submission shows confirmation and resets the form.",
  "src/app/error.tsx":
    "Displays the route error, includes a reference when the error has a digest, and offers a retry and links to home and support.",
  "src/app/dashboard/admin/layout.tsx":
    "Supplies the admin navigation destinations and role label to the shared dashboard shell.",
  "src/app/dashboard/customer/layout.tsx":
    "Supplies customer overview, rental, payment, and profile routes to the shared dashboard shell.",
  "src/app/dashboard/provider/layout.tsx":
    "Supplies the provider navigation destinations and role label to the shared dashboard shell.",
  "src/app/dashboard/admin/blog/[id]/edit/page.tsx":
    "Loads the post for the route ID and opens the shared editor. It presents loading and error responses at the route boundary.",
  "src/app/dashboard/admin/blog/new/page.tsx":
    "Opens the shared blog form without an existing record so the form uses its create flow.",
  "src/app/dashboard/provider/gear/[id]/edit/page.tsx":
    "Loads the provider’s listing, selects the route ID, and passes the selected listing to the shared gear form. Bundled data can supply a matching listing.",
  "src/app/dashboard/provider/gear/new/page.tsx":
    "Opens the shared gear form for a new listing.",
  "src/app/dashboard/customer/profile/page.tsx":
    "Uses the shared profile form for customer account edits.",
  "src/app/dashboard/admin/profile/page.tsx":
    "Uses the shared profile form for administrator account edits.",
  "src/app/dashboard/provider/profile/page.tsx":
    "Uses the shared profile form for provider account edits.",
  "src/app/payment/success/page.tsx":
    "Displays the success message for the payment redirect and can include the order reference supplied in the query.",
  "src/app/payment/cancel/page.tsx":
    "Displays a canceled checkout and offers navigation back to rentals or the homepage.",
  "src/components/dashboard/dashboard-shell.tsx":
    "Builds dashboard navigation from the provided role and links. It marks active routes, renders theme and account controls, and navigates after logout.",
  "src/components/dashboard/stat-card.tsx":
    "Displays a dashboard measure with its label and icon, and can include supporting text.",
  "src/components/navbar.tsx":
    "Shows navigation choices for guests and authenticated users. It handles the mobile menu, theme changes, role-specific dashboard links, and logout.",
  "src/components/theme-provider.tsx":
    "Persists the light or dark choice in local storage, defaults to dark, and synchronizes the document class and color scheme. Consumers read or change the choice through context.",
  "src/components/ui/pagination-controls.tsx":
    "Shows first, last, and neighboring page choices, inserts ellipses across gaps, and disables navigation beyond the first and last page.",
  "src/components/ui/select.tsx":
    "Wraps Radix Select with Rentino styles, positioning, and selection indicators. The primitives provide keyboard navigation, selection, and disabled state.",
  "src/components/ui/dropdown-menu.tsx":
    "Wraps Radix dropdown primitives to style the portal, nested menus, items, separators, and checked indicators.",
  "src/components/ui/alert-dialog.tsx":
    "Wraps Radix alert-dialog primitives with shared styling for the overlay, content, accessible title and description, and confirm or cancel actions.",
  "src/components/ui/dialog.tsx":
    "Wraps Radix Dialog with the project’s portal, overlay, close control, and heading styles.",
  "src/components/ui/form.tsx":
    "Connects React Hook Form field state to shared controls, labels, descriptions, and error messages through context and generated IDs.",
  "src/components/providers/google-provider.tsx":
    "Supplies the configured public Google client ID to the OAuth provider used by its children.",
};

module.exports = { workflows, methods, purposes };
