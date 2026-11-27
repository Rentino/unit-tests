const notes = {
  "next.config.ts":
    "Configures the external host allowlist for Next.js image optimization. The allowed patterns are HTTPS for images.unsplash.com and plus.unsplash.com. Locally served assets follow Next’s local image pipeline.",
  "src/middleware.ts.desabled":
    "An inactive deployment-era middleware draft. The filename excludes it from the current Next routing conventions. Treat the code as historical and use the current layout and backend guards to understand live authorization.",
  "src/app/layout.tsx":
    "Defines the root document, Persian language and RTL direction, metadata, font setup, and application-wide providers. It wraps every App Router segment.",
  "src/app/page.tsx":
    "The public landing page loads gear, categories, and published blog posts in parallel. It unwraps the expected data arrays, maps gear records to card props, uses demo content for empty or unavailable data, and composes the marketing sections around those results.",
  "src/app/gear/page.tsx":
    "Client-side catalog. Its mount effect loads gear and categories. Subsequent search, category, Rial price range, sort, and pagination are computed in the component. A failing request swaps in bundled data.",
  "src/app/gear/[slug]/page.tsx":
    "Resolves a public listing slug through the API list then detail endpoint. It builds a page with images, specs, reviews, related listings, and a rental card. When the API result is unavailable it looks for the same slug in the demo catalog and invokes notFound for an unfamiliar slug.",
  "src/app/blog/page.tsx":
    "Loads the public blog list, checks the response envelope, and renders cards for available posts. It can use the bundled articles when live data is unavailable.",
  "src/app/blog/[slug]/page.tsx":
    "Awaits the dynamic slug, fetches the matching article, and assembles article metadata and content. A bundled matching post is a fallback and an unknown slug reaches the not-found boundary.",
  "src/app/(auth)/login/page.tsx":
    "Collects credentials with a React form, calls the auth context, and routes successful sessions. Demo buttons and Google credential callbacks use the context’s distinct login methods.",
  "src/app/(auth)/register/page.tsx":
    "Collects registration fields including role and password confirmation, validates their shape, and delegates session creation to the auth context before navigating.",
  "src/app/dashboard/layout.tsx":
    "Sets up the outer dashboard route boundary. The role-specific layouts compose dashboard navigation and use the authenticated user state.",
  "src/app/dashboard/admin/page.tsx":
    "Loads stats from the admin API envelope and derives demo stats when the API fails. It maps order statuses and counts onto Persian summary cards and chart props.",
  "src/app/dashboard/admin/blog/page.tsx":
    "Paginates and filters posts through the list hook, adapts missing data to an empty array, and renders loading, empty, or populated states. Publish changes and deletes trigger a list refresh.",
  "src/app/dashboard/admin/categories/page.tsx":
    "Manages the categories grid and its edit dialog. It accepts bare arrays and enveloped arrays. Create and update interpret response shapes, refresh or update in-memory entries, and deletion requires confirmation.",
  "src/app/dashboard/admin/gear/page.tsx":
    "Loads a server-paginated gear list and reads the returned metadata. Visibility toggles patch the listing and update the local row. Changing page triggers another fetch with the retained limit.",
  "src/app/dashboard/admin/rentals/page.tsx":
    "Loads filtered rental rows and pagination metadata. On a failed call it maps the bundled rentals into row-shaped data, then renders the customer, items, dates, amount, and status.",
  "src/app/dashboard/admin/users/page.tsx":
    "Loads user data or bundled users, and presents role/search filters with local pagination. A status toggle sends a PATCH and updates the corresponding local row after success.",
  "src/app/dashboard/customer/page.tsx":
    "Loads the customer’s rentals and payments together, adapting live responses and demo fallbacks into view models. Memoized calculations and filters feed the statistics, rental history, and payment history.",
  "src/app/dashboard/customer/orders/page.tsx":
    "Renders customer orders and item details from the API or demo fixtures. Order state informs payment and review actions and the UI exposes loading and error handling.",
  "src/app/dashboard/customer/orders/[id]/pay/page.tsx":
    "Resolves a rental ID from one of the supported list response shapes, with a demo fallback. After a choice is selected it creates a payment, extracts the backend redirect URL, and assigns it to window.location. The backend currently supplies its own simulation page.",
  "src/app/dashboard/customer/payments/page.tsx":
    "Normalizes bare and nested API responses into payment rows, with bundled examples for unavailable data. It displays payment status, transaction ID, method, dates, and the Rial amount converted to Toman.",
  "src/app/dashboard/provider/page.tsx":
    "Presents provider totals, recent orders, and the six-month revenue chart. It falls back to statistics derived from the bundled catalog and orders.",
  "src/app/dashboard/provider/orders/page.tsx":
    "Normalizes several order-list envelopes, extracts legacy item and customer aliases, and renders actions for the states the page knows how to advance. The backend remains responsible for ownership and transition rules.",
  "src/components/dashboard/BlogForm.tsx":
    "Loads category choices and reuses one form for drafts and publication. Editing updates an existing ID; publishing sends another request after persistence. The create-and-publish path currently reads the ID from the top-level response, while the API wraps it in data.",
  "src/components/dashboard/profile-form.tsx":
    "Uses the authenticated user to initialize and reset editable form fields. It shows a loading state until auth is ready and saves the normalized profile fields through the API.",
  "src/components/gear/gear-form.tsx":
    "Builds create and edit payloads from form state. It loads categories, maintains image and specification rows, converts numeric fields, and chooses the provider POST or PUT using the presence of initial gear.",
  "src/components/ui/button.tsx":
    "Renders either a native button or a Radix Slot. Native loading state disables the button and adds a spinner. The asChild path keeps the caller’s element as the single child.",
  "src/app/globals.css":
    "Defines Rentino’s light and dark custom properties, maps them into Tailwind’s inline theme, and supplies the document, Persian chip, and animation rules. The stylesheet has a structural assertion for the chip; Jest does not instrument CSS.",
  "src/hooks/useApi.tsx":
    "Provides client hooks for loading single results and paginated data. The hooks manage loading, error, and refetch state, and use effect cleanup around async requests.",
  "src/lib/api.ts":
    "The shared fetch client serializes request bodies, includes credentials, and parses JSON responses. It treats an eligible 401 as a possible expired session, shares one refresh request across callers, and retries the original once. Non-successful responses become ApiRequestError values with status and field errors when available.",
  "src/lib/auth-context.tsx":
    "Owns browser session state. On mount it loads the active user; actions call password, Google, registration, and logout endpoints or set an in-memory demo user. React context shares the state with consumers.",
  "src/lib/category-icons.tsx":
    "Maps category icon slugs to Lucide components. The map includes aliases kept for earlier category data.",
  "src/lib/content.ts":
    "Provides Persian demo fixtures for gear, categories, orders, payments, posts, reviews, and dashboards. Relative sample dates are computed at module load in UTC. The fixtures preserve integer Rial source amounts and relationships among IDs.",
  "src/lib/format.ts":
    "Normalizes digit scripts and Persian search input and supplies currency, calendar, range, and relative-time display helpers. Formatters use Persian Intl settings and the Tehran time zone where a calendar date is involved.",
  "src/lib/gear.ts":
    "Defines the frontend representation of a gear response and converts it into the property names, numeric price, available-state label, and fallback values used by rendered gear cards.",
  "src/lib/labels.ts":
    "Holds Persian role, availability, rental, and payment display strings keyed by the domain values used by API types and components.",
  "src/lib/utils.ts":
    "Combines conditional Tailwind-style class values through clsx and tailwind-merge. It also exposes the compatibility date helper that delegates to the Persian formatter.",
  "src/lib/validations.ts":
    "Declares Zod schemas and inferred TypeScript payload types for client forms. Consumers use the schemas before constructing their request payloads.",
  "src/types/index.ts":
    "Declares shared frontend types and unions for users, gear, categories, orders, payments, reviews, and blog data. Type-only declarations do not execute at runtime.",
  "backend/src/main.ts":
    "Bootstraps Nest, installs cookie parsing, applies versioned routing and CORS, registers a global validation pipe, and conditionally publishes Swagger documentation. The conventional health endpoint remains outside the version prefix.",
  "backend/src/app.module.ts":
    "Wires the Nest feature modules and global request infrastructure. Configuration and JWT providers are initialized here; the global interceptor and error filter implement common response shapes.",
  "backend/src/auth/auth.controller.ts":
    "Translates auth requests into AuthService calls and manages response cookies for access and refresh tokens. Login and refresh return a user DTO while keeping token strings in HttpOnly cookies.",
  "backend/src/auth/auth.service.ts":
    "Implements account registration, password login, profile lookup, refresh rotation, and logout. User persistence, password hashing, token operations, and public serialization meet at this service boundary.",
  "backend/src/auth/dto/register.dto.ts":
    "Declares the public registration DTO. Class validators enforce the expected name, email, password, and public roles; administrator is intentionally unavailable through this route.",
  "backend/src/auth/token.service.ts":
    "Signs JWTs with separate access and refresh keys, stores a SHA-256 digest for each refresh token, and manages expiry and revocation. AuthService coordinates rotation by consuming the submitted token and then issuing a new pair.",
  "backend/src/blog/blog.service.ts":
    "Separates published public queries from administrative queries. It prepares paginated results, allocates slugs, manages publication state and timestamps, and serializes stored posts.",
  "backend/src/categories/categories.service.ts":
    "Lists and maintains catalog categories. It derives a unique slug by probing successive candidates, responds with public category DTOs, and checks dependencies before a delete.",
  "backend/src/common/decorators/current-user.decorator.ts":
    "Extracts the authenticated principal from the HTTP request as a Nest controller parameter.",
  "backend/src/common/decorators/raw-response.decorator.ts":
    "Attaches metadata read by the response interceptor to allow an endpoint to return raw content.",
  "backend/src/common/decorators/response-message.decorator.ts":
    "Attaches a per-handler response message for the common API success envelope.",
  "backend/src/common/decorators/roles.decorator.ts":
    "Stores allowed role metadata on a Nest handler or class for RolesGuard.",
  "backend/src/common/dto/pagination.dto.ts":
    "Transforms numeric query strings into page and limit values, validates their range, and derives the offset for Prisma. The maximum limit is 100.",
  "backend/src/common/filters/http-exception.filter.ts":
    "Maps thrown errors to the shared API error response. Expected HTTP exceptions preserve their status and public fields, and unexpected failures are logged and translated to a neutral 500.",
  "backend/src/common/guards/jwt-auth.guard.ts":
    "Extracts a token from the cookie or Bearer header, verifies it, and attaches the expected identity fields to the request for later guards and controllers.",
  "backend/src/common/guards/roles.guard.ts":
    "Reads the effective allowed roles from handler and class metadata. Routes without role metadata pass the guard, while protected routes require a matching authenticated role.",
  "backend/src/common/interceptors/transform.interceptor.ts":
    "Shapes successful handler results as the application API envelope. Paginated data moves its metadata to the envelope and raw-response routes leave their content unwrapped.",
  "backend/src/common/interfaces/paginated.ts":
    "Defines the paginated value and calculates pagination metadata used by list endpoints and the response interceptor.",
  "backend/src/common/pipes/validation-exception.factory.ts":
    "Flattens nested class-validator property errors into dot-delimited field keys. The shorter summary message and the per-field arrays travel together in the API response.",
  "backend/src/common/utils/dates.ts":
    "Parses date-only strings or timestamps into UTC-midnight representations of Tehran calendar days. Produces date-only API strings and calculates the exclusive-end number of nights between dates.",
  "backend/src/common/utils/duration.ts":
    "Converts a short duration string into whole seconds. Invalid strings use the caller’s fallback. The JWT service uses it to read configurable token lifetimes.",
  "backend/src/common/utils/json.ts":
    "Normalizes scalar values to displayable strings and returns an empty string for unsupported shapes. Gear specification serialization uses this boundary.",
  "backend/src/common/utils/serializable.ts":
    "Runs a callback through Prisma with serializable isolation and retries the bounded write-conflict category. Other failures propagate immediately.",
  "backend/src/common/utils/slug.ts":
    "Builds a normalized slug while preserving Persian letters. Separators collapse and stripped inputs use the given fallback.",
  "backend/src/common/utils/uuid.ts":
    "Classifies whether a string has the UUID shape used to choose an ID or slug query.",
  "backend/src/dashboard/dashboard.service.ts":
    "Calculates role-specific totals and chart data from Prisma queries. Provider revenue is tied to earned order states, and chart buckets use six calendar months with Persian labels.",
  "backend/src/gear/gear.serializer.ts":
    "Constructs a public API listing DTO from gear and optional relations. It normalizes specification values and includes provider email only when requested by the administrative path.",
  "backend/src/gear/gear.service.ts":
    "Implements public, provider, and admin listing queries and provider edits. Changes consider owner identity, stock deltas, slug uniqueness, and rental history; historical listings are archived.",
  "backend/src/payments/payment.serializer.ts":
    "Converts the payment record into the API shape with normalized dates and the integer Rial denomination.",
  "backend/src/payments/payments.service.ts":
    "Creates or resets a simulated payment, builds the callback URL, and handles settlement or cancellation. Settlement moves a valid order to paid and updates availability inside a serializable transaction.",
  "backend/src/payments/simulated-gateway.ts":
    "Builds the simulated gateway’s HTML with a Persian amount and local form actions. Its output varies with payment state.",
  "backend/src/prisma/prisma.service.ts":
    "Provides the Nest-managed Prisma client lifecycle for all persistence services.",
  "backend/src/rentals/availability.ts":
    "Recomputes stored available stock from total stock and aggregate reserved quantity. Repeated listing IDs are collapsed and missing rows are skipped.",
  "backend/src/rentals/rental-status.ts":
    "Defines rental transitions allowed for customer, provider, and system and lists which states block overlaps or reserve displayed stock.",
  "backend/src/rentals/rental.serializer.ts":
    "Maps rental orders, item and gear summaries, optional customer data, and payment details into the API shape, preserving compatibility aliases consumed by frontend pages.",
  "backend/src/rentals/rentals.service.ts":
    "Coordinates date validation, overlap queries, quantity and price calculations, and persistence for rentals. Provider and customer operations enforce ownership and transition rules and recompute availability when the stored state changes.",
  "backend/src/reviews/review.serializer.ts":
    "Builds a public review result with the customer display subset and the frontend gear ID alias.",
  "backend/src/reviews/reviews.service.ts":
    "Creates reviews and serves paged review data. It validates review eligibility and recalculates the gear’s cached rating after a write.",
  "backend/src/users/user.serializer.ts":
    "Defines the safe public user shape. It selects display, role, state, and date fields and intentionally omits the password digest.",
  "backend/src/users/users.service.ts":
    "Fetches and updates public profiles and administrative user records. It centralizes user filtering, persistence, and DTO conversion.",
  "backend/prisma/schema.prisma":
    "Defines the PostgreSQL storage model and generated client. Entity relationships tie provider listings and customer orders to users. Money uses integer Rial and rental start and end fields use calendar dates.",
  "backend/prisma/seed.ts":
    "Builds a deterministic demo catalog and related users, orders, reviews, and payments through stable-key upserts. It aligns fixture dates to UTC midnight and recomputes availability and rating fields from demo records.",
  "backend/docker/init-db.sql":
    "Creates the isolated database configured for backend integration tests when PostgreSQL initializes. The unit runner uses mocked Prisma delegates.",
};

const workflows = [
  {
    title: "Cookie sessions and retry",
    summary:
      "A client request includes cookies and uses the normal JSON response envelope. A first eligible 401 starts or joins the shared refresh attempt. On success the client repeats the original request once. Backend authentication and token rotation have their own checks.",
    source: "src/lib/api.ts",
    unit: "request",
    suite: "comment-unit-tests/frontend/api.test.cjs",
    test: 8,
    guide:
      "From the request options, remove the client-only auth flag and build the fetch options. Keep credentials set to include, combine the headers, and serialize a provided body. Read the returned content type before parsing. On the first eligible 401, await the shared refresh and recurse with the retry guard. An unsuccessful response is converted to ApiRequestError, preserving status and field messages. On success, return the JSON envelope.",
  },
  {
    title: "Rental overlap and price",
    summary:
      "Stored rental dates represent calendar boundaries. A booking conflicts only when its proposed quantity and existing overlapping quantities exceed stock. The strict inequalities permit a return and a new start on the same date.",
    source: "backend/src/rentals/rentals.service.ts",
    unit: "RentalsService.create",
    suite: "comment-unit-tests/backend/rentals-and-payments.test.cjs",
    test: 97,
    guide:
      "Normalize both dates, reject invalid or non-positive durations, then begin the transaction. Identify the active listing and count quantities from intersecting rental rows in blocking states. Compare the request with remaining capacity. For an accepted request, calculate the subtotal as nights times unit price times quantity and persist the order and items. The two test rows provide four occupied units against five total, then attempt one or two more.",
  },
  {
    title: "Rejected session verification",
    summary:
      "The request guard chooses a cookie or Bearer token, awaits verification, and attaches the verified identity. A verifier rejection produces the public expired-session message and leaves the request without a user.",
    source: "backend/src/common/guards/jwt-auth.guard.ts",
    unit: "JwtAuthGuard.canActivate",
    suite: "comment-unit-tests/backend/auth/jwt-guard.test.cjs",
    test: 68,
    guide:
      "Each test row builds an HTTP-like request and a verifier that rejects with a distinct error. The cookie row also supplies a header and expects one verification of the cookie. The header row checks the selected Bearer value. Both cases assert the 401 status and public text, then inspect the request to verify that the guard left the identity unset.",
  },
  {
    title: "Payment settlement",
    summary:
      "The client follows a URL returned by the API. The backend uses a simulated payment page, so test coverage is on the state change and same-origin form structure rather than a live processor.",
    source: "backend/src/payments/payments.service.ts",
    unit: "PaymentsService.complete",
    suite: "comment-unit-tests/backend/rentals-and-payments.test.cjs",
    test: 278,
    guide:
      "Load the payment and its order in the transaction, check the current user and payment state, and determine whether the system can move the order to PAID. Complete the payment with a timestamp, update the order, and recompute the affected gear availability. The test verifies the three writes and the returned order ID.",
  },
  {
    title: "Create then publish a blog post",
    summary:
      "The successful create response wraps its ID in data. The current form reads the top-level ID, producing an undefined publish path. The suite runs the desired behavior as an expected failure.",
    source: "src/components/dashboard/BlogForm.tsx",
    unit: "persist",
    suite: "comment-unit-tests/frontend/browser/forms.test.cjs",
    test: 75,
    guide:
      "Normalize optional cover image data before sending it. For an existing post, PUT the payload and return the known ID. For a new post, POST the payload and return the created ID. The publish handler then bases its PATCH path on that result. The regression test fills the real form, gives the POST a standard API envelope, and checks for the nested ID in the PATCH path.",
  },
];

const checks = [
  ["frontend/api.test.cjs", [8, 36, 60, 74], ["src/lib/api.ts"]],
  [
    "frontend/demo-and-styles.test.cjs",
    [11],
    ["src/lib/content.ts", "src/lib/format.ts"],
  ],
  ["frontend/demo-and-styles.test.cjs", [25], ["src/app/globals.css"]],
  [
    "frontend/format.test.cjs",
    [25, 33, 38, 42, 48, 57, 67],
    ["src/lib/format.ts"],
  ],
  ["frontend/format.test.cjs", [48], ["src/lib/utils.ts"]],
  ["frontend/format.test.cjs", [75], ["src/lib/category-icons.tsx"]],
  ["frontend/format.test.cjs", [89], ["src/lib/labels.ts"]],
  ["frontend/server-pages.test.cjs", [34, 67], ["src/app/page.tsx"]],
  [
    "frontend/server-pages.test.cjs",
    [75],
    ["src/app/blog/page.tsx", "src/app/blog/[slug]/page.tsx"],
  ],
  [
    "frontend/server-pages.test.cjs",
    [90, 101],
    ["src/app/gear/[slug]/page.tsx"],
  ],
  [
    "frontend/browser/auth-and-button.test.cjs",
    [46, 60, 70, 98, 108],
    ["src/lib/auth-context.tsx"],
  ],
  [
    "frontend/browser/auth-and-button.test.cjs",
    [125],
    ["src/components/ui/button.tsx"],
  ],
  [
    "frontend/browser/categories.test.cjs",
    [38, 47, 53, 75, 99],
    ["src/app/dashboard/admin/categories/page.tsx"],
  ],
  [
    "frontend/browser/checkout.test.cjs",
    [44, 55, 72, 97],
    ["src/app/dashboard/customer/orders/[id]/pay/page.tsx"],
  ],
  [
    "frontend/browser/dashboards.test.cjs",
    [64, 81],
    ["src/app/dashboard/admin/page.tsx"],
  ],
  [
    "frontend/browser/dashboards.test.cjs",
    [88],
    ["src/app/dashboard/provider/page.tsx"],
    "provider overview",
  ],
  [
    "frontend/browser/dashboards.test.cjs",
    [88],
    ["src/app/dashboard/customer/page.tsx"],
    "customer overview",
  ],
  [
    "frontend/browser/dashboards.test.cjs",
    [88],
    ["src/app/dashboard/customer/orders/page.tsx"],
    "customer orders",
  ],
  [
    "frontend/browser/dashboards.test.cjs",
    [88],
    ["src/app/dashboard/admin/rentals/page.tsx"],
    "admin rentals",
  ],
  [
    "frontend/browser/dashboards.test.cjs",
    [88],
    ["src/app/dashboard/admin/users/page.tsx"],
    "admin users",
  ],
  [
    "frontend/browser/dashboards.test.cjs",
    [108],
    ["src/app/dashboard/admin/blog/page.tsx"],
  ],
  [
    "frontend/browser/dashboards.test.cjs",
    [122],
    ["src/app/dashboard/admin/gear/page.tsx"],
  ],
  [
    "frontend/browser/forms.test.cjs",
    [47, 62, 75],
    ["src/components/dashboard/BlogForm.tsx"],
  ],
  [
    "frontend/browser/forms.test.cjs",
    [103, 114],
    ["src/components/gear/gear-form.tsx"],
  ],
  [
    "frontend/browser/forms.test.cjs",
    [148],
    ["src/components/dashboard/profile-form.tsx"],
  ],
  [
    "frontend/browser/gear-listing.test.cjs",
    [52, 74, 111],
    ["src/app/gear/page.tsx"],
  ],
  [
    "frontend/browser/order-response.test.cjs",
    [42, 57],
    ["src/app/dashboard/provider/orders/page.tsx"],
  ],
  [
    "frontend/browser/order-response.test.cjs",
    [64, 79],
    ["src/app/dashboard/customer/payments/page.tsx"],
  ],
  ["backend/auth.test.cjs", [25], ["backend/src/auth/dto/register.dto.ts"]],
  [
    "backend/auth.test.cjs",
    [41, 62, 105],
    ["backend/src/auth/token.service.ts"],
  ],
  [
    "backend/auth.test.cjs",
    [62],
    [
      "backend/src/auth/auth.service.ts",
      "backend/src/users/user.serializer.ts",
    ],
  ],
  ["backend/auth.test.cjs", [124], ["backend/src/auth/auth.controller.ts"]],
  ["backend/bootstrap.test.cjs", [16], ["backend/src/app.module.ts"]],
  [
    "backend/bootstrap.test.cjs",
    [30],
    ["backend/src/main.ts", "backend/src/common/constants.ts"],
  ],
  [
    "backend/catalog.test.cjs",
    [27],
    ["src/lib/gear.ts", "backend/src/gear/gear.serializer.ts"],
  ],
  [
    "backend/catalog.test.cjs",
    [44, 67, 86],
    ["backend/src/gear/gear.service.ts"],
  ],
  [
    "backend/catalog.test.cjs",
    [117],
    ["backend/src/categories/categories.service.ts"],
  ],
  [
    "backend/catalog.test.cjs",
    [146],
    [
      "backend/src/rentals/rental.serializer.ts",
      "backend/src/payments/payment.serializer.ts",
    ],
  ],
  [
    "backend/catalog.test.cjs",
    [171],
    ["backend/src/reviews/review.serializer.ts"],
  ],
  [
    "backend/catalog.test.cjs",
    [192],
    ["backend/src/reviews/reviews.service.ts"],
  ],
  ["backend/common.test.cjs", [50], ["backend/src/common/utils/dates.ts"]],
  ["backend/common.test.cjs", [62], ["backend/src/common/utils/duration.ts"]],
  ["backend/common.test.cjs", [74], ["backend/src/common/utils/json.ts"]],
  ["backend/common.test.cjs", [92], ["backend/src/common/utils/slug.ts"]],
  ["backend/common.test.cjs", [98], ["backend/src/common/utils/uuid.ts"]],
  [
    "backend/common.test.cjs",
    [105, 130],
    ["backend/src/common/utils/serializable.ts"],
  ],
  [
    "backend/common.test.cjs",
    [145],
    ["backend/src/common/dto/pagination.dto.ts"],
  ],
  [
    "backend/common.test.cjs",
    [178],
    [
      "backend/src/common/interceptors/transform.interceptor.ts",
      "backend/src/common/decorators/raw-response.decorator.ts",
      "backend/src/common/decorators/response-message.decorator.ts",
      "backend/src/common/interfaces/paginated.ts",
    ],
  ],
  [
    "backend/common.test.cjs",
    [213],
    ["backend/src/common/pipes/validation-exception.factory.ts"],
  ],
  [
    "backend/common.test.cjs",
    [213, 247],
    ["backend/src/common/filters/http-exception.filter.ts"],
  ],
  [
    "backend/common.test.cjs",
    [275],
    [
      "backend/src/common/guards/jwt-auth.guard.ts",
      "backend/src/common/decorators/current-user.decorator.ts",
    ],
  ],
  [
    "backend/common.test.cjs",
    [310],
    [
      "backend/src/common/guards/jwt-auth.guard.ts",
      "backend/src/common/guards/roles.guard.ts",
      "backend/src/common/decorators/roles.decorator.ts",
    ],
  ],
  [
    "backend/dashboard-and-blog.test.cjs",
    [15],
    ["backend/src/dashboard/dashboard.service.ts"],
  ],
  [
    "backend/dashboard-and-blog.test.cjs",
    [78],
    ["backend/src/blog/blog.service.ts"],
  ],
  [
    "backend/rentals-and-payments.test.cjs",
    [34, 50],
    ["backend/src/rentals/rental-status.ts"],
  ],
  [
    "backend/rentals-and-payments.test.cjs",
    [60],
    ["backend/src/rentals/availability.ts"],
  ],
  [
    "backend/rentals-and-payments.test.cjs",
    [97, 155, 167, 200],
    ["backend/src/rentals/rentals.service.ts"],
  ],
  [
    "backend/rentals-and-payments.test.cjs",
    [228, 278, 313],
    ["backend/src/payments/payments.service.ts"],
  ],
  [
    "backend/rentals-and-payments.test.cjs",
    [334],
    ["backend/src/payments/simulated-gateway.ts"],
  ],
  ["backend/seed.test.cjs", [65], ["backend/prisma/seed.ts"]],
];

const expandedSuites = {
  "backend/auth/auth.controller.test.cjs": {
    targets: ["backend/src/auth/auth.controller.ts"],
    purpose:
      "Calls controller handlers with a fake auth service and response to check cookie options, the user returned to the client, and behavior when the service rejects.",
  },
  "backend/auth/auth.service.test.cjs": {
    targets: ["backend/src/auth/auth.service.ts"],
    purpose:
      "Exercises auth decisions with controlled account, password, and token dependencies. Covers registration, sign-in, refresh rejection and rotation, and sign-out behavior.",
  },
  "backend/auth/jwt-guard.test.cjs": {
    targets: ["backend/src/common/guards/jwt-auth.guard.ts"],
    purpose:
      "Uses a fake verifier to check cookie precedence and header fallback, the attached principal, and the different public errors for a missing credential or a rejected verification.",
  },
  "backend/auth/token.service.test.cjs": {
    targets: ["backend/src/auth/token.service.ts"],
    purpose:
      "Supplies deterministic JWT and Prisma doubles to check expiry, digest storage, refresh token lookup, and revocation without signing or storing live credentials.",
  },
  "backend/blog/admin-blog.controller.test.cjs": {
    targets: ["backend/src/blog/admin-blog.controller.ts"],
    purpose:
      "Calls the Nest handlers with a mocked blog service and checks forwarding of pagination, author and post IDs, publication flags, and original service exceptions.",
  },
  "backend/blog/blog.service.test.cjs": {
    targets: ["backend/src/blog/blog.service.ts"],
    purpose:
      "Stubs Prisma calls to verify public and admin queries, slug selection, edits, publication timestamps, and behavior when a post or requested resource is unavailable.",
  },
  "backend/categories/categories.service.test.cjs": {
    targets: ["backend/src/categories/categories.service.ts"],
    purpose:
      "Supplies category records, slug collisions, references, and database failures to check the queries, returned DTOs, and mapped errors for category changes.",
  },
  "backend/common/error-envelope.test.cjs": {
    targets: [],
    purpose:
      "Passes thrown values through the real HTTP filter and validation factory. It checks serialized errors, HTTP status, logging, and nested validation paths.",
  },
  "backend/dashboard/dashboard.service.test.cjs": {
    targets: ["backend/src/dashboard/dashboard.service.ts"],
    purpose:
      "Uses a fixed UTC clock and fake aggregates to check the 30-day cutoff, six monthly revenue buckets, rating precision, missing role and payment totals, and database error propagation.",
  },
  "backend/gear/gear.dto.test.cjs": {
    targets: ["backend/src/gear/dto/gear.dto.ts"],
    purpose:
      "Transforms plain input to each real DTO, then checks class-validator error keys, defaults, numeric conversion, and derived query values.",
  },
  "backend/gear/gear.service.test.cjs": {
    targets: ["backend/src/gear/gear.service.ts"],
    purpose:
      "Uses fake Prisma delegates to check gear queries and mutations, including category selection, sorting, ownership rules, and how listing history affects deletion.",
  },
  "backend/gear/provider-gear.controller.test.cjs": {
    targets: ["backend/src/gear/provider-gear.controller.ts"],
    purpose:
      "Calls handlers with different provider identities and inspects exact service arguments and outcomes for listing, mutation, archiving, and rejection.",
  },
  "backend/health/health.controller.test.cjs": {
    targets: [],
    purpose:
      "Controls the database probe and lifecycle methods independently to verify the healthy and degraded responses, connection and disconnection, and error propagation.",
  },
  "backend/payments/payments.controller.test.cjs": {
    targets: ["backend/src/payments/payments.controller.ts"],
    purpose:
      "Calls payment handlers with fake services and HTTP responses. It inspects simulation redirects, result pages, and handling of service outcomes.",
  },
  "backend/payments/payments.service.test.cjs": {
    targets: ["backend/src/payments/payments.service.ts"],
    purpose:
      "Controls simulated payment records and database transactions to check checkout creation, payment reuse, successful and failed settlement, and guarded state changes.",
  },
  "backend/rentals/rental.dto.test.cjs": {
    targets: ["backend/src/rentals/dto/rental.dto.ts"],
    purpose:
      "Transforms request-shaped objects and checks the nested item DTOs, date and quantity constraints, allowed status changes, and pagination bounds.",
  },
  "backend/rentals/rentals.controller.test.cjs": {
    targets: ["backend/src/rentals/rentals.controller.ts"],
    purpose:
      "Checks the arguments and returned values when handlers pass customer identity, requests, and service exceptions through to Nest.",
  },
  "backend/rentals/rentals.service.test.cjs": {
    targets: ["backend/src/rentals/rentals.service.ts"],
    purpose:
      "Controls gear and order records to check price calculation, stock and date checks, querying, ownership, status transitions, and whether rejected operations leave the records untouched.",
  },
  "backend/reviews/reviews.service.test.cjs": {
    targets: ["backend/src/reviews/reviews.service.ts"],
    purpose:
      "Models reviews and qualifying orders through fake Prisma delegates to check review eligibility, duplicates, validation, and rating updates.",
  },
  "backend/users/users.service.test.cjs": {
    targets: ["backend/src/users/users.service.ts"],
    purpose:
      "Controls the user database doubles to check profile updates, administrator changes, and missing or conflicting records.",
  },
  "frontend/browser/admin/blog-editor-route.test.cjs": {
    targets: ["src/app/dashboard/admin/blog/[id]/edit/page.tsx"],
    purpose:
      "Drives the edit route through its real request hook. A deferred success checks loading and the editor props, while rejected and empty responses check the banner.",
  },
  "frontend/browser/admin/blog-list.test.cjs": {
    targets: ["src/app/dashboard/admin/blog/page.tsx"],
    purpose:
      "Mounts the real tabs, pagination, and delete dialog with fake requests. It checks publishing, returning to draft, canceling deletion, retrying, and resetting the list page when the status filter changes.",
  },
  "frontend/browser/admin/category-errors.test.cjs": {
    targets: ["src/app/dashboard/admin/categories/page.tsx"],
    purpose:
      "Submits category forms and confirms deletion in jsdom. It checks that a rejected request leaves the editable state or row intact and permits another attempt.",
  },
  "frontend/browser/admin/gear-errors.test.cjs": {
    targets: ["src/app/dashboard/admin/gear/page.tsx"],
    purpose:
      "Exercises listing visibility controls with successful and rejected requests, then checks the rendered row and error feedback.",
  },
  "frontend/browser/admin/rental-list.test.cjs": {
    targets: ["src/app/dashboard/admin/rentals/page.tsx"],
    purpose:
      "Supplies populated, empty, and malformed pages to check quantity and customer rendering, pagination, query filters, and refresh after fallback.",
  },
  "frontend/browser/admin/users.test.cjs": {
    targets: ["src/app/dashboard/admin/users/page.tsx"],
    purpose:
      "Renders user data with mocked requests to check local filtering and pagination, status updates, protected administrator rows, and retry after failure.",
  },
  "frontend/browser/auth/login-page.test.cjs": {
    targets: ["src/app/(auth)/login/page.tsx"],
    purpose:
      "Drives password and demo sign-in and Google credential events through the real page with a fake auth context. It examines navigation, validation, and displayed failures.",
  },
  "frontend/browser/auth/register-page.test.cjs": {
    targets: ["src/app/(auth)/register/page.tsx"],
    purpose:
      "Submits the real registration form with varied roles and input, then checks valid payloads, field errors, and feedback when account creation fails.",
  },
  "frontend/browser/dashboard/customer-overview.test.cjs": {
    targets: ["src/app/dashboard/customer/page.tsx"],
    purpose:
      "Mocks concurrent rentals and payments with different response shapes. The cases check computed totals, filter effects, actions, and bundled data after either request fails.",
  },
  "frontend/browser/dashboard/customer-payments.test.cjs": {
    targets: ["src/app/dashboard/customer/payments/page.tsx"],
    purpose:
      "Supplies direct and wrapped payment lists to verify metadata, status and method labels, dates, item details and the demo fallback when a list cannot be shown.",
  },
  "frontend/browser/dashboard/dashboard-layout.test.cjs": {
    targets: ["src/app/dashboard/layout.tsx"],
    purpose:
      "Varies the mocked auth context and current path to check the loading boundary, guest return URL, and role-specific navigation.",
  },
  "frontend/browser/dashboard/dashboard-shell.test.cjs": {
    targets: ["src/components/dashboard/dashboard-shell.tsx"],
    purpose:
      "Checks exact and nested route highlighting, opens the real account menu, and uses a deferred logout to verify when navigation occurs.",
  },
  "frontend/browser/dashboard/provider-overview.test.cjs": {
    targets: ["src/app/dashboard/provider/page.tsx"],
    purpose:
      "Feeds dashboard field aliases and missing data through the real page. The chart double exposes its dataset so the tests can inspect the values without layout-dependent rendering.",
  },
  "frontend/browser/forms/blog-form-errors.test.cjs": {
    targets: ["src/components/dashboard/BlogForm.tsx"],
    purpose:
      "Submits the real editor with mocked categories and persistence. It exercises draft, edit and publish failures and checks which requests and toasts follow.",
  },
  "frontend/browser/forms/contact-page.test.cjs": {
    targets: ["src/app/contact/page.tsx"],
    purpose:
      "Fills the real contact form. Fake timers control the simulated submission so valid cases can check pending state and reset, while invalid fields can be corrected and resubmitted.",
  },
  "frontend/browser/forms/gear-form-errors.test.cjs": {
    targets: ["src/components/gear/gear-form.tsx"],
    purpose:
      "Drives the gear editor and checks trimmed and converted payloads, category choices, validation feedback, and state after failed create or update requests.",
  },
  "frontend/browser/forms/profile-form.test.cjs": {
    targets: ["src/components/dashboard/profile-form.tsx"],
    purpose:
      "Renders a mocked auth profile, edits fields, and verifies the normalized updates, refreshed state, and feedback for validation and request failures.",
  },
  "frontend/browser/gear/catalog-responses.test.cjs": {
    targets: ["src/app/gear/page.tsx"],
    purpose:
      "Supplies live and malformed gear/category responses and checks the resulting catalog and fallback options. It drives both page controls and verifies sorting from the first page.",
  },
  "frontend/browser/gear/provider-edit.test.cjs": {
    targets: ["src/app/dashboard/provider/gear/[id]/edit/page.tsx"],
    purpose:
      "Uses live, malformed, empty, and unavailable gear data to determine which listing, if any, reaches the real route’s editor boundary.",
  },
  "frontend/browser/gear/provider-inventory.test.cjs": {
    targets: ["src/app/dashboard/provider/gear/page.tsx"],
    purpose:
      "Stimulates provider inventory controls with mocked requests and verifies filtering, loading and mutation outcomes in the rendered listings.",
  },
  "frontend/browser/gear/rent-now-card.test.cjs": {
    targets: ["src/components/gear/rent-now-card.tsx"],
    purpose:
      "Combines rental dates and auth states to check availability, calculated booking details, request arguments, and how the card reports rejected requests.",
  },
  "frontend/browser/hooks/use-api.test.cjs": {
    targets: ["src/hooks/useApi.tsx"],
    purpose:
      "Runs the hooks through mounted components. Deferred completions check races when paths change, while retries check that pending and error state settle to new data.",
  },
  "frontend/browser/navigation/global-error.test.cjs": {
    targets: ["src/app/error.tsx"],
    purpose:
      "Mounts the error component with and without an error digest. It verifies logging, the retry callback, and the two recovery links.",
  },
  "frontend/browser/navigation/navbar.test.cjs": {
    targets: ["src/components/navbar.tsx"],
    purpose:
      "Checks guest and account links in desktop and mobile navigation, keyboard menu access, logout, and theme toggling through local storage and the real provider.",
  },
  "frontend/browser/orders/checkout-errors.test.cjs": {
    targets: ["src/app/dashboard/customer/orders/[id]/pay/page.tsx"],
    purpose:
      "Drives the real checkout interface with rejected order or payment requests. It checks per-error feedback, payment retry, and the eventual redirect.",
  },
  "frontend/browser/orders/checkout-summary.test.cjs": {
    targets: ["src/app/dashboard/customer/orders/[id]/pay/page.tsx"],
    purpose:
      "Varies gear titles, image data, and response shapes by order ID. It checks Next’s not-found signal, disables payment until selection, and verifies retry after a malformed gateway response.",
  },
  "frontend/browser/orders/customer-reviews.test.cjs": {
    targets: ["src/app/dashboard/customer/orders/page.tsx"],
    purpose:
      "Opens review controls from rental rows and checks which orders permit review, submitted data, failure feedback, and whether the dialog can be used again.",
  },
  "frontend/browser/orders/provider-actions.test.cjs": {
    targets: ["src/app/dashboard/provider/orders/page.tsx"],
    purpose:
      "Supplies incoming orders with varied statuses and API results to check the actions offered, outgoing transition requests, updated rows, and error feedback.",
  },
  "frontend/browser/ui/pagination-controls.test.cjs": {
    targets: ["src/components/ui/pagination-controls.tsx"],
    purpose:
      "Mounts first, middle, and last pages and verifies number links, gaps, the active page, and disabled controls through their callbacks.",
  },
  "frontend/browser/ui/select.test.cjs": {
    targets: ["src/components/ui/select.tsx"],
    purpose:
      "Mounts the Radix-based select with real triggers and options. It checks keyboard choices, focus restoration, and suppression of disabled actions in jsdom.",
  },
  "frontend/node/api/error-handling.test.cjs": {
    targets: ["src/lib/api.ts"],
    purpose:
      "Stubs fetch responses and request failures to check JSON/body handling, error envelopes, refresh eligibility, and one retry after session renewal.",
  },
  "frontend/node/routes/blog-page-responses.test.cjs": {
    targets: [],
    purpose:
      "Resolves the page functions with a mocked fetch and renders their returned React trees to markup. It checks live results, optional fields, malformed responses, demo fallbacks, and not-found signaling.",
  },
  "frontend/node/routes/home-page-data.test.cjs": {
    targets: ["src/app/page.tsx"],
    purpose:
      "Renders the resolved homepage with mixed public API responses. It checks isolated section fallbacks and whether a malformed gear row can be skipped without discarding a valid sibling.",
  },
  "frontend/node/routes/gear-page-responses.test.cjs": {
    targets: ["src/app/gear/[slug]/page.tsx"],
    purpose:
      "Controls both public gear fetches while rendering the resolved page to markup. It checks the list-to-detail lookup, related listings, reviews, and fallback after a bad payload or unsuccessful response.",
  },
};

const expandedCaseChecks = [
  [
    "backend/common/error-envelope.test.cjs",
    /HTTP error envelope|unexpected errors/,
    "backend/src/common/filters/http-exception.filter.ts",
  ],
  [
    "backend/common/error-envelope.test.cjs",
    /validation message|merges constraints/,
    "backend/src/common/pipes/validation-exception.factory.ts",
  ],
  [
    "backend/health/health.controller.test.cjs",
    /reports healthy|degrades gracefully/,
    "backend/src/health/health.controller.ts",
  ],
  [
    "backend/health/health.controller.test.cjs",
    /onModuleInit|onModuleDestroy/,
    "backend/src/prisma/prisma.service.ts",
  ],
  [
    "frontend/browser/navigation/navbar.test.cjs",
    /applies the next theme/,
    "src/components/theme-provider.tsx",
  ],
  [
    "frontend/node/routes/blog-page-responses.test.cjs",
    /index/,
    "src/app/blog/page.tsx",
  ],
  [
    "frontend/node/routes/blog-page-responses.test.cjs",
    /article|demo slug/,
    "src/app/blog/[slug]/page.tsx",
  ],
];

module.exports = {
  notes,
  workflows,
  checks,
  expandedSuites,
  expandedCaseChecks,
};
