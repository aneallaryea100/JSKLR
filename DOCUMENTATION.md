# JSKLR Platform — Complete Technical Documentation

> A holistic guide to understanding the architecture, data flow, and skills required to have total control of this project.

## Table of Contents

1. [What This Project Actually Is](#1-what-this-project-actually-is)
2. [High-Level Architecture](#2-high-level-architecture)
3. [How the Pieces Talk to Each Other](#3-how-the-pieces-talk-to-each-other)
4. [Backend Deep Dive](#4-backend-deep-dive)
5. [Frontend Deep Dive](#5-frontend-deep-dive)
6. [Database Design](#6-database-design)
7. [The Three Hardest Concepts](#7-the-three-hardest-concepts)
8. [Complete Skill Map](#8-complete-skill-map)
9. [Learning Roadmap](#9-learning-roadmap)

---

## 1. What This Project Actually Is

JSKLR is a **multi-tenant SaaS booking platform**. Think of it like Calendly or Acuity Scheduling, but instead of being a single product, it is a **platform that powers many businesses simultaneously**.

The word **"multi-tenant"** is the key concept. A **tenant** is any business that signs up — a barbershop, a yoga studio, a dog groomer. Each tenant gets:

- Their own booking page at `theirbusiness.jsklr.com`
- Their own isolated admin dashboard
- Their own staff, services, and customers
- Their own Stripe account to receive money directly

Critically, **tenants never see each other's data**, even though they all share the same database and codebase. This isolation is enforced by filtering every single database query with a `tenantId`.

```
One codebase
One database
One backend
    │
    ├── tenant: acme-barbers.jsklr.com   → sees only their data
    ├── tenant: zen-yoga.jsklr.com       → sees only their data
    └── tenant: paws-grooming.jsklr.com  → sees only their data
```

---

## 2. High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        MONOREPO  (pnpm)                          │
│                                                                   │
│   ┌─────────────────┐         ┌──────────────────────────────┐  │
│   │   apps/web       │         │       apps/backend           │  │
│   │   Next.js 14     │◄───────►│       Fastify + Node.js      │  │
│   │   port 3000      │  HTTP   │       port 3001              │  │
│   └─────────────────┘         └──────────────┬───────────────┘  │
│                                               │                   │
│   ┌─────────────────┐         ┌──────────────▼───────────────┐  │
│   │  packages/shared │         │       Infrastructure          │  │
│   │  Zod schemas     │         │  ┌──────────┐ ┌──────────┐  │  │
│   │  TypeScript types│         │  │PostgreSQL │ │  Redis   │  │  │
│   └─────────────────┘         │  └──────────┘ └──────────┘  │  │
│                                │  ┌──────────┐ ┌──────────┐  │  │
│                                │  │  Stripe  │ │  BullMQ  │  │  │
│                                │  └──────────┘ └──────────┘  │  │
│                                └──────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
```

### Why a monorepo?

A monorepo puts multiple apps and packages inside one repository. This project uses **pnpm workspaces** to link three packages together:

| Package | Role |
|---|---|
| `apps/backend` | The REST API server |
| `apps/web` | The Next.js frontend |
| `packages/shared` | Zod schemas and TypeScript types shared between both |

The benefit: you define a data shape **once** in `packages/shared` and both the frontend and backend use it. If you change the shape of a booking object, TypeScript will flag every broken reference across the entire codebase at compile time — before any code ships.

---

## 3. How the Pieces Talk to Each Other

### Every HTTP request lifecycle (backend)

```
Browser / Frontend
        │
        │  HTTP request (e.g. GET /api/bookings)
        ▼
┌────── Fastify ────────────────────────────────────────────┐
│                                                            │
│  1.  onRequest hook → Tenant Middleware                    │
│      • Reads the Host header                               │
│        e.g. "acme-barbers.jsklr.com"                      │
│      • Looks up the tenant by slug or custom domain        │
│      • Attaches req.tenant to the request object           │
│                                                            │
│  2.  preHandler → authenticate / authorize                 │
│      • Reads "Authorization: Bearer <token>" header        │
│      • Verifies the JWT signature using JWT_SECRET         │
│      • Decodes payload: { sub, email, role, tenantId }     │
│      • Attaches req.user to the request object             │
│      • Checks req.user.role against the required roles     │
│                                                            │
│  3.  Route handler runs                                    │
│      • Validates request body with Zod                     │
│      • Queries the DB via Prisma, always filtered by       │
│        tenantId from req.user.tenantId or req.tenant       │
│      • Returns a JSON response                             │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### The booking payment lifecycle

```
Customer fills the booking form on /book
        │
        ▼
POST /api/bookings
        │
        ├── Re-validate that the slot is still available (DB check)
        │   (Never trust the frontend selection alone)
        ├── Create Booking record  → status: PENDING
        ├── Create Stripe PaymentIntent on the tenant's Stripe account
        ├── Create Payment record  → status: PENDING
        └── Return { clientSecret, bookingId } to the browser

Browser renders the Stripe <PaymentElement> using the clientSecret
        │
Customer submits their card details
        │
Stripe processes the payment on their servers
        │
        ▼
Stripe sends a webhook event → POST /api/webhooks/stripe
        │
        ├── Verify the webhook signature (proves it is really Stripe)
        │
        ├── Event: payment_intent.succeeded
        │     ├── Update Payment record  → status: SUCCEEDED
        │     ├── Update Booking record  → status: CONFIRMED
        │     └── Add a job to BullMQ queue: "send confirmation email"
        │
        └── BullMQ worker picks up the job asynchronously
              └── Sends confirmation email via Resend API
```

> **Critical rule:** The booking is only confirmed after the Stripe webhook fires — never on the frontend redirect alone. The webhook is the source of truth because it comes directly from Stripe's servers, not from the customer's browser.

---

## 4. Backend Deep Dive

### Directory structure explained

```
apps/backend/src/
│
├── index.ts
│     Entry point. Starts the Fastify server and loads BullMQ workers.
│
├── app.ts
│     Builds the Fastify instance. Registers all plugins (JWT, CORS,
│     Helmet, rate limiter, cookies) and mounts all route groups.
│     This is the "wiring" file — it connects every piece together.
│
├── config/
│   ├── env.ts       Reads process.env and validates every variable with
│   │                Zod on startup. If anything is missing or malformed,
│   │                the server refuses to start. Prevents the classic
│   │                "works locally, crashes in production" bug.
│   │
│   ├── prisma.ts    Singleton Prisma client. One shared DB connection
│   │                for the entire server process.
│   │
│   ├── redis.ts     ioredis client used by BullMQ and rate limiting.
│   │
│   └── stripe.ts    Stripe SDK instance with API version pinned.
│
├── middleware/
│   └── tenant.ts    Runs on EVERY incoming request via an onRequest hook.
│                    Extracts the tenant from the subdomain or custom domain
│                    and attaches it to req.tenant. Routes that don't need
│                    a tenant (like /api/admin) skip this silently.
│
├── plugins/
│   └── auth.ts      Adds two Fastify decorators:
│                      fastify.authenticate  → verifies any valid JWT
│                      fastify.authorize(...roles) → verifies JWT AND role
│                    Also types req.user as JwtPayload globally.
│
├── routes/
│   ├── auth/        POST register, login, logout, refresh, forgot-password
│   ├── tenants/     GET/PATCH tenant info, analytics, Stripe Connect
│   ├── services/    Full CRUD for services
│   ├── staff/       Full CRUD for staff + availability schedules
│   ├── bookings/    Create booking, list, update status, cancel
│   ├── availability/ GET /slots — the time slot generation endpoint
│   ├── payments/    List payments, issue refunds, export CSV
│   ├── admin/       Super admin routes — all tenants, platform analytics
│   └── webhooks/
│       └── stripe.ts  Handles Stripe events. Raw body parsing is required
│                      here so the signature can be verified. This is the
│                      most security-critical file in the project.
│
├── services/
│   ├── auth.service.ts
│   │     Password hashing with scrypt (safer than bcrypt for Node.js),
│   │     JWT payload building, and all refresh token DB operations
│   │     (save, rotate, revoke).
│   │
│   └── availability.service.ts
│         The slot generation algorithm. Given a service, date, and
│         optional staff member, it returns all possible time slots
│         with an "available" flag on each.
│
├── jobs/
│   ├── queues.ts    Declares named BullMQ queue instances. Just
│   │                definitions — no logic lives here.
│   │
│   └── workers.ts   The actual job processors. Each worker listens to
│                    a queue and executes when a job arrives.
│                    Confirmation emails, 24h reminders, cancel-unpaid-bookings.
│
└── types/
    └── index.ts     JwtPayload type, pagination helpers, shared interfaces.
```

### Authentication — JWT + Refresh Token flow explained

```
Step 1: User logs in (POST /api/auth/login)
         │
         ▼
Server creates TWO tokens:

┌─────────────────────────────────────────────────────────┐
│ ACCESS TOKEN                                             │
│  • Expires in 15 minutes                                 │
│  • Signed with JWT_SECRET                                │
│  • Sent in the response BODY                             │
│  • Stored in Redux state (in memory, never localStorage) │
│  • Sent as "Authorization: Bearer <token>" on every call │
│  • Short-lived so a stolen token is worthless quickly    │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│ REFRESH TOKEN                                            │
│  • Expires in 7 days                                     │
│  • Signed with JWT_REFRESH_SECRET (different key)        │
│  • Sent as an HTTP-only cookie                           │
│  • "HTTP-only" = JavaScript CANNOT read it               │
│    (this blocks XSS attacks from stealing sessions)      │
│  • Also stored in the RefreshToken DB table              │
│  • Used only to request a new access token               │
└─────────────────────────────────────────────────────────┘

Step 2: When the access token expires (401 response)
         │
         ▼
RTK Query's baseQueryWithReauth intercepts the 401
         │
         ▼
Automatically calls POST /api/auth/refresh
(the HTTP-only cookie is sent automatically by the browser)
         │
         ├── Valid refresh token in DB → issue new access token
         │   + new refresh token (old one deleted — "token rotation")
         │
         └── Expired or not in DB → dispatch(logout()) to Redux
```

### The availability slot generation algorithm

Located in `src/services/availability.service.ts`. This is the most complex business logic in the project.

```
Input: { tenantId, serviceId, date, staffId? }

1. Find the service record (to get its duration in minutes)

2. Find all eligible staff for that service on that day:
   • Staff must be active (isActive: true)
   • Staff must offer that service (row in StaffService table)
   • Staff must have an Availability record for that day of week

3. Check for blocked dates:
   • Tenant-wide blocked dates (e.g. bank holidays)
   • Staff-specific blocked dates (e.g. annual leave)
   • If blocked → return [] immediately

4. Load all existing bookings for that date and staff
   (status NOT cancelled — pending and confirmed both block slots)

5. Load buffer time from TenantSettings
   (e.g. 15 min buffer means a 60-min service occupies 75 min of calendar)

For each eligible staff member:
  For their availability window (e.g. Mon 09:00 to 17:00):

    current = startTime (09:00)

    while (current + serviceDuration + bufferTime) <= endTime:

      Check: does this slot overlap ANY existing booking?
        → yes → mark as unavailable
        → no  → mark as available

      Check: is this slot in the past?
        → yes → mark as unavailable

      Append { start, end, staffId, staffName, available } to results
      current = current + serviceDuration   (advance to next slot)

Output: Array<TimeSlot>
```

---

## 5. Frontend Deep Dive

### Next.js App Router — how routing works

```
apps/web/src/app/
│
├── layout.tsx                Root layout. Wraps the entire app in
│                             <StoreProvider> (Redux) and <Toaster>.
│                             Runs on every page.
│
├── page.tsx                  → renders at /
│                             Marketing homepage.
│
├── (auth)/                   Route GROUP — the parentheses mean this
│   │                         folder name does NOT appear in the URL.
│   │                         Used to share an auth layout.
│   ├── login/page.tsx        → renders at /login
│   └── register/page.tsx     → renders at /register
│
├── (dashboard)/              Route GROUP — applies the sidebar layout
│   │                         to all dashboard pages without the folder
│   │                         name appearing in the URL.
│   ├── layout.tsx            Renders the <DashboardSidebar> alongside
│   │                         every page inside this group.
│   └── dashboard/
│       ├── page.tsx          → /dashboard (redirects to /dashboard/overview)
│       ├── overview/         → /dashboard/overview
│       ├── bookings/         → /dashboard/bookings
│       ├── services/         → /dashboard/services
│       ├── staff/            → /dashboard/staff
│       ├── calendar/         → /dashboard/calendar
│       ├── payments/         → /dashboard/payments
│       └── settings/         → /dashboard/settings
│
└── book/
    └── page.tsx              → /book
                              Customer-facing 6-step booking wizard.
```

### "use client" vs Server Components

Next.js 14 App Router introduces a distinction that trips up most beginners:

| | Server Component (default) | Client Component (`"use client"`) |
|---|---|---|
| Runs on | Server only | Browser |
| Can use | `async/await`, DB access | `useState`, `useEffect`, event handlers |
| Can use Redux | No | Yes |
| Sent to browser | HTML only | HTML + JavaScript bundle |

In this project, **all interactive pages are Client Components** because they use Redux, forms, and event handlers. The `"use client"` directive at the top of a file opts it into the browser bundle.

### Redux store — what lives where and why

Redux follows one strict rule in this project: **only truly global state lives in Redux**. Local UI state (a modal open/close, a form input) stays in `useState`.

```
store/
│
├── slices/
│   ├── authSlice.ts
│   │     Stores: user object, accessToken, isAuthenticated, isLoading
│   │     Why Redux: every part of the app needs to know who is logged in.
│   │     The token is kept in memory (not localStorage) to prevent XSS.
│   │
│   ├── tenantSlice.ts
│   │     Stores: the current tenant's full record including settings
│   │     Why Redux: the dashboard, all API calls, and branding all
│   │     depend on knowing the current tenant context.
│   │
│   ├── bookingFlowSlice.ts
│   │     Stores: selected service, staff, date, slot, customer details,
│   │     current step (1–6), clientSecret after booking creation
│   │     Why Redux: the 6-step form spans the whole page. State must
│   │     survive navigation between steps without prop drilling.
│   │
│   └── uiSlice.ts
│         Stores: sidebarOpen, activeModal, notifications array
│         Why Redux: any component anywhere can trigger a toast
│         notification or toggle the sidebar without prop drilling.
│
└── api/
    ├── baseApi.ts        Defines the RTK Query base with auto-refresh
    │                     logic (re-tries failed requests after refreshing
    │                     the access token).
    ├── authApi.ts        register, login, logout, refresh
    ├── bookingsApi.ts    list, get, create, updateStatus, cancel
    ├── servicesApi.ts    list, get, create, update, delete
    ├── staffApi.ts       list, get, create, update, delete, availability
    ├── availabilityApi.ts  getAvailableSlots
    ├── paymentsApi.ts    list, refund
    ├── tenantApi.ts      get, update, updateSettings, analytics, stripeConnect
    └── analyticsApi.ts   getPlatformAnalytics (super admin)
```

### RTK Query — how data fetching works

RTK Query replaces `useEffect + fetch`. Every endpoint is defined once with a tag system that handles cache invalidation automatically.

```typescript
// ── DEFINITION (defined once in the API slice) ────────────────────

listBookings: builder.query({
  query: (params) => ({ url: "/api/bookings", params }),
  providesTags: ["Booking"],        // "this endpoint provides Booking data"
}),

createBooking: builder.mutation({
  query: (body) => ({ url: "/api/bookings", method: "POST", body }),
  invalidatesTags: ["Booking"],     // "after this runs, refetch Booking data"
}),

// ── USAGE (in any component) ──────────────────────────────────────

// Automatically fetches, caches, and provides loading/error state:
const { data, isLoading, error } = useListBookingsQuery({ page: 1 });

// Returns a function + loading state:
const [createBooking, { isLoading: creating }] = useCreateBookingMutation();

// When createBooking() succeeds:
// RTK Query sees that "Booking" is invalidated
// It automatically re-runs useListBookingsQuery in the background
// The UI updates without any manual state management
```

### The 6-step booking flow state machine

```
Step 1  Browse services
          │  dispatch(selectService(service))
          ▼
Step 2  Choose staff (or "any available")
          │  dispatch(selectStaff(staff))
          ▼
Step 3  Pick a date → time slots load from API
          │  dispatch(selectDate(date))
          │  dispatch(selectSlot(slot))
          ▼
Step 4  Enter customer details (name, email, phone, notes)
          │  form submit
          ▼
Step 5  POST /api/bookings
          Server re-validates the slot is still free
          Creates Booking (PENDING) + PaymentIntent
          Returns { clientSecret, stripeAccount }
          │  dispatch(setBookingCreated(...))
          ▼
Step 6  Stripe <PaymentElement> rendered with clientSecret
          Customer enters card → stripe.confirmPayment()
          Stripe webhook fires on the backend
          │  setPaymentDone(true)
          ▼
        Confirmation screen
```

---

## 6. Database Design

### Why every table has `tenantId`

```sql
-- WITHOUT tenantId isolation (security bug — data leak):
SELECT * FROM bookings WHERE id = '123';
-- Could return a booking from any tenant

-- WITH tenantId isolation (correct):
SELECT * FROM bookings WHERE id = '123' AND "tenantId" = 'tenant_abc';
-- Only returns the booking if it belongs to this specific tenant
```

This is enforced in application code, not at the database level. Every Prisma query in every route handler includes `tenantId` in the `where` clause. A missing `tenantId` filter is a **security vulnerability**, not just a bug.

### Complete data model

```
Tenant (one business)
  │
  ├── TenantSettings (1:1)
  │     currency, timezone, depositPercentage, bufferTime,
  │     cancellationPolicy, emailNotifications, smsNotifications
  │
  ├── Users (1:many)
  │     role: ADMIN | STAFF | CUSTOMER | SUPER_ADMIN
  │     └── RefreshTokens (1:many)   active login sessions
  │
  ├── Services (1:many)
  │     name, description, duration (minutes), price, depositAmount
  │     └── StaffServices (many:many join table with Staff)
  │
  ├── Staff (1:many)
  │     linked to a User record (1:1), bio, isActive
  │     ├── StaffServices   which services they can perform
  │     └── Availability    working hours per day of week
  │
  ├── BlockedDates (1:many)
  │     tenant-wide or staff-specific dates that are unavailable
  │
  ├── Bookings (1:many)
  │     customerName, customerEmail, customerPhone,
  │     startTime, endTime (UTC), status, totalAmount, depositAmount
  │     └── Payments (1:many)   deposit + remainder payments
  │
  └── Notifications (1:many)
        log of every email/SMS sent, with error tracking
```

### How Stripe Connect works in this context

Standard Stripe flows money into **your** account. Stripe Connect flows money into **someone else's** account while you act as the platform.

```
Customer pays £100 for a haircut
        │
        ▼
Stripe Connect (using tenant's stripeAccountId: "acct_xxxx")
        │
        ├── £100 deposited into the barbershop's bank account
        └── (future) platform fee % → deposited into JSKLR's account

API call example:
  stripe.paymentIntents.create(
    { amount: 10000, currency: "gbp", ... },
    { stripeAccount: "acct_xxxx" }   ← this routes the money to the tenant
  )
```

Each tenant has a `stripeAccountId` and `stripeOnboarded` flag stored in the Tenant table. The onboarding flow uses Stripe's hosted Connect onboarding UI and a webhook (`account.updated`) that sets `stripeOnboarded: true` once their bank details are verified.

---

## 7. The Three Hardest Concepts

### Concept 1: JSON Web Tokens (JWT)

A JWT is a self-contained, cryptographically signed credential. It has three base64-encoded parts separated by dots:

```
eyJhbGciOiJIUzI1NiJ9        ← Header:    algorithm = HS256
.
eyJzdWIiOiJ1c2VyXzEyMyIsInJvbGUiOiJBRE1JTiIsInRlbmFudElkIjoiYWJjIn0
                              ← Payload:   { sub, role, tenantId, exp }
.
SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
                              ← Signature: HMAC-SHA256(header.payload, secret)
```

The payload is **not encrypted** — anyone can base64-decode it. The signature is what makes it trustworthy. The server re-computes the signature on every request using the secret key. If they match, the token is valid and has not been tampered with.

**Key insight:** The server never stores access tokens in a database. It just verifies the signature. This is called "stateless authentication" — the token itself carries all the information needed.

### Concept 2: Zod schema validation

Zod defines the shape of data and enforces it at runtime. It also infers TypeScript types from the schema so you never have to write the same shape twice.

```typescript
// Define the shape ONCE:
const createBookingSchema = z.object({
  serviceId: z.string().min(1),
  startTime: z.string().datetime(),
  customerEmail: z.string().email(),
  customerPhone: z.string().min(7),
});

// Infer the TypeScript type from it (no duplication):
type CreateBookingInput = z.infer<typeof createBookingSchema>;
// → { serviceId: string; startTime: string; customerEmail: string; customerPhone: string }

// Validate at the API boundary (runtime check):
const result = createBookingSchema.safeParse(req.body);
if (!result.success) {
  // result.error.flatten() gives friendly field-level error messages
  return reply.status(400).send({ issues: result.error.flatten() });
}
// result.data is now fully typed AND guaranteed to be valid
```

**The principle:** Validate at boundaries (incoming HTTP requests, external API responses). Trust everywhere else. Do not re-validate internal function calls.

### Concept 3: BullMQ job queues

Some work should not block an HTTP response. Sending an email takes 200–500ms. A customer should not wait for that. BullMQ solves this with an async job queue backed by Redis.

```
HTTP Request arrives
        │
        ▼
Route handler runs
        │
        ├── Fast work: create the booking in PostgreSQL (~5ms)
        ├── Add job to queue: confirmationQueue.add({ bookingId })
        │     → Redis stores the job immediately
        └── Return 201 response to client  (~10ms total, very fast)

─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─

In the background (asynchronously, in workers.ts):
        │
        ▼
BullMQ Worker is always listening to the queue in Redis
        │
        ├── Job arrives: { bookingId: "abc123" }
        ├── Fetch full booking details from PostgreSQL
        ├── Call Resend API to send confirmation email  (~300ms)
        └── Mark job complete. If it fails → BullMQ retries automatically.
```

**Why Redis?** Jobs are stored in Redis (not in memory) so they survive server restarts. If the server crashes mid-job, BullMQ will retry when it comes back up. Redis is the backbone that makes background work reliable.

---

## 8. Complete Skill Map

### Core language

| Technology | What it does in this project | Importance |
|---|---|---|
| **TypeScript** | Typed superset of JavaScript. Used in every single file across backend and frontend. Without it, a project this size becomes unmaintainable. | Critical |
| **Node.js** | The JavaScript runtime the backend runs on. Understanding the event loop, module system, and async behaviour is essential. | Critical |

### Backend

| Technology | What it does in this project | Importance |
|---|---|---|
| **Fastify** | The HTTP server framework. Handles routing, middleware (hooks), plugins, and request/reply lifecycle. Similar to Express but faster and more TypeScript-native. | Critical |
| **Prisma ORM** | Database access layer. You write TypeScript objects; Prisma generates and runs SQL. Also manages schema migrations. | Critical |
| **PostgreSQL** | The relational database. Stores all persistent application data. Understanding indexes, foreign keys, and query performance matters at scale. | Critical |
| **Zod** | Runtime schema validation at API boundaries. Doubles as the TypeScript type source of truth via `z.infer<>`. | Critical |
| **jsonwebtoken / @fastify/jwt** | JWT signing and verification for authentication. | Critical |
| **Redis** | In-memory data store. Used by BullMQ as the job queue transport layer, and by the rate limiter. | Important |
| **BullMQ** | Job queue system built on Redis. Runs background tasks: emails, SMS, auto-cancel unpaid bookings. | Important |
| **Stripe SDK** | Payment processing and Stripe Connect. The most complex third-party integration in the project. | Important |
| **Resend** | Transactional email sending API. Used for booking confirmations and reminders. | Moderate |
| **Twilio** | SMS sending. Used for booking reminders. | Moderate |
| **ioredis** | The Node.js Redis client used to connect to Redis. | Moderate |
| **Pino** | Structured JSON logging. Ships with Fastify. | Low |

### Frontend

| Technology | What it does in this project | Importance |
|---|---|---|
| **React 18** | The UI component framework. The foundation that Next.js is built on. Understanding components, props, state, and effects is non-negotiable. | Critical |
| **Next.js 14 (App Router)** | React framework with file-based routing, layouts, server/client component model, and deployment optimisations. | Critical |
| **Tailwind CSS** | Utility-first CSS framework. Every visual style in the project is applied via class names like `bg-purple-600`, `rounded-xl`, `flex items-center`. | Critical |
| **Redux Toolkit** | Global state management. `createSlice`, `configureStore`, `useSelector`, `useDispatch`. | Critical |
| **RTK Query** | Data fetching and server state caching (built into Redux Toolkit). Replaces `useEffect + fetch` entirely. | Critical |
| **React Hook Form** | Form state management. Handles registration, validation, errors, and submission without re-rendering the whole form on every keystroke. | Critical |
| **Zod + @hookform/resolvers** | Connects Zod schemas to React Hook Form for form-level validation. | Critical |
| **Stripe.js / @stripe/react-stripe-js** | The frontend payment SDK. Renders the `<PaymentElement>` component and handles `stripe.confirmPayment()`. | Important |
| **FullCalendar.js** | The calendar component used in the dashboard calendar view. | Moderate |
| **Framer Motion** | Animation library. Smooth transitions between booking steps and UI elements. | Low |
| **Lucide React** | SVG icon library used throughout the UI. | Low |
| **date-fns** | Date manipulation utility. Formatting, parsing, and comparing dates safely. | Moderate |
| **next-themes** | Dark mode toggle support. | Low |

### Infrastructure and DevOps (Phase 7)

| Technology | What it does in this project | Importance |
|---|---|---|
| **Vercel** | Hosts the Next.js frontend. Supports custom domains per tenant via wildcard domains. | Important |
| **Railway or Supabase** | Managed PostgreSQL hosting with automatic backups. | Important |
| **Upstash** | Serverless Redis hosting. Pay-per-request, scales to zero. | Important |
| **pnpm workspaces** | Monorepo package manager. Links `apps/` and `packages/` together so they can import each other. | Moderate |
| **Git** | Version control. Essential for all development. | Critical |

---

## 9. Learning Roadmap

Master these in order. Each stage builds directly on the previous one. Trying to learn Stage 4 without Stage 2 will feel impossible.

---

### Stage 1 — JavaScript and TypeScript Fundamentals
**Estimated time: 3–4 weeks**

Everything else in this project is built on these. There are no shortcuts.

**JavaScript ES6+ to master:**
- `async/await` and Promises (almost every function in this project is async)
- Destructuring: `const { name, email } = user`
- Spread operator: `{ ...existing, newField: value }`
- Arrow functions, `map`, `filter`, `reduce`
- ES Modules: `import` / `export`
- Optional chaining: `user?.tenantId`
- Nullish coalescing: `value ?? defaultValue`

**TypeScript to master:**
- Basic types: `string`, `number`, `boolean`, `null`, `undefined`
- Interfaces and type aliases
- Union types: `"ADMIN" | "STAFF" | "CUSTOMER"`
- Generics: `Array<T>`, `Promise<T>`, `Record<K, V>`
- `as const` — why `"STAFF" as const` narrows the type
- `z.infer<typeof schema>` — inferring types from Zod schemas
- Module augmentation — how `declare module "fastify" { ... }` extends a library's types

**Resources:** TypeScript Handbook (typescriptlang.org/docs), javascript.info

---

### Stage 2 — Backend Foundations
**Estimated time: 4 weeks**

**HTTP fundamentals:**
- Request methods: GET (read), POST (create), PATCH (partial update), DELETE (remove)
- Status codes: 200 (ok), 201 (created), 400 (bad input), 401 (not authenticated), 403 (not authorised), 404 (not found), 409 (conflict), 500 (server error)
- Headers: `Content-Type`, `Authorization`, `Cookie`, `Host`
- The difference between query params (`?date=2024-01-01`) and request body

**Fastify specifically:**
- How to register a route: `fastify.get('/path', handler)`
- The lifecycle hooks: `onRequest`, `preHandler`, `onSend`
- Plugins with `fastify-plugin` — why they share scope
- Decorators — how `fastify.authenticate` is added to the instance
- The difference between `req.params`, `req.query`, `req.body`, and `req.headers`

**PostgreSQL + SQL:**
- `SELECT`, `INSERT`, `UPDATE`, `DELETE`
- `WHERE`, `JOIN`, `ORDER BY`, `LIMIT`, `OFFSET`
- Primary keys, foreign keys, unique constraints
- Why indexes matter (`@@index([tenantId])` in the Prisma schema)
- Transactions — running multiple queries atomically

**Prisma:**
- The `schema.prisma` file — models, fields, relations, enums
- `prisma migrate dev` — how schema changes become SQL migrations
- `prisma generate` — why you run this after schema changes
- Query methods: `findUnique`, `findFirst`, `findMany`, `create`, `update`, `delete`, `upsert`
- Relations in queries: `include` (loads related data), `select` (picks specific fields)
- The `where` clause and filtering
- `count`, `aggregate` for analytics queries

**Milestone:** Build a complete CRUD REST API for a single resource (e.g. a todo list) with Fastify + Prisma + PostgreSQL. Include validation, proper status codes, and pagination.

---

### Stage 3 — Frontend Foundations
**Estimated time: 4 weeks**

**React 18:**
- Components as functions that return JSX
- Props — passing data from parent to child
- `useState` — local component state
- `useEffect` — side effects (running code when something changes)
- Event handlers: `onClick`, `onChange`, `onSubmit`
- Conditional rendering: `{condition && <Component />}`
- List rendering: `{items.map(item => <Item key={item.id} />)}`

**Next.js 14 App Router:**
- File-based routing: the folder structure IS the URL structure
- `layout.tsx` — shared UI that wraps child pages
- Route groups `(folder)` — shared layout without URL segment
- `"use client"` directive — when and why to use it
- `useRouter()` for programmatic navigation
- `redirect()` in server components
- `Link` component for navigation without full page reload

**Tailwind CSS:**
- The utility-first concept: one class = one CSS property
- Layout: `flex`, `grid`, `items-center`, `justify-between`, `gap-4`
- Sizing: `w-full`, `h-10`, `max-w-2xl`, `px-4`, `py-2`
- Colours: `bg-purple-600`, `text-slate-900`, `border-slate-200`
- Hover and focus states: `hover:bg-purple-500`, `focus:ring-2`
- Responsive prefixes: `sm:grid-cols-2`, `lg:grid-cols-4`
- The `cn()` utility — merging Tailwind classes conditionally

**Milestone:** Build a multi-page Next.js app with a sidebar layout, a data table page, and a form page using Tailwind for all styling.

---

### Stage 4 — State Management
**Estimated time: 2–3 weeks**

**Redux Toolkit core:**
- `createSlice` — defines actions and reducers together
- `configureStore` — assembles the store from slices
- `useSelector` — reads data from the store in a component
- `useDispatch` — sends actions to the store
- The Redux data flow: dispatch action → reducer updates state → selector re-renders component

**RTK Query:**
- `createApi` and `injectEndpoints` — defining API endpoints
- `builder.query` — for GET requests (cached automatically)
- `builder.mutation` — for POST/PATCH/DELETE requests
- `providesTags` and `invalidatesTags` — the cache invalidation system
- The generated hooks: `useXxxQuery()` and `useXxxMutation()`
- The `baseQuery` with re-authentication logic (how 401 errors trigger a token refresh)

**Key mental model:**
- Redux slices = client state (does not come from the server)
- RTK Query = server state (data that lives in your database)
- Never put server data in a Redux slice manually. Let RTK Query manage it.

**Milestone:** Build a dashboard that fetches a list from an API using RTK Query, allows creating new items (invalidating the cache), and stores the logged-in user in a Redux slice.

---

### Stage 5 — Authentication and Security
**Estimated time: 1–2 weeks**

**JWT authentication:**
- How `jwt.sign(payload, secret, { expiresIn })` creates a token
- How `jwt.verify(token, secret)` validates and decodes it
- What "claims" are: `sub` (subject/userId), `exp` (expiry), `iat` (issued at), `role`, `tenantId`
- Why the payload is NOT secret (base64, not encrypted)
- Why the signature IS what makes it trustworthy

**Access token + refresh token pattern:**
- Why access tokens are short-lived (15 min)
- Why refresh tokens live in HTTP-only cookies (not localStorage)
- The "token rotation" pattern — always issue a new refresh token when one is used
- How RTK Query's `baseQueryWithReauth` intercepts 401s and retries automatically

**Security concepts:**
- **XSS (Cross-Site Scripting):** Malicious scripts injected into your page. Mitigation: HTTP-only cookies for tokens, Content-Security-Policy via Helmet.
- **CSRF (Cross-Site Request Forgery):** Tricking a user's browser into making requests. Mitigation: `sameSite: "lax"` on cookies.
- **SQL Injection:** Malicious SQL in user input. Mitigation: Prisma parameterises all queries automatically.
- **Rate limiting:** Prevents brute-force attacks on login. Already configured via `@fastify/rate-limit`.

---

### Stage 6 — Payments with Stripe
**Estimated time: 1–2 weeks**

**Stripe fundamentals:**
- The PaymentIntent lifecycle: created → processing → succeeded / failed
- `stripe.paymentIntents.create({ amount, currency })` — always in the smallest currency unit (cents/pence)
- The client secret — a temporary token given to the browser to complete the payment
- Why you NEVER process payments on the frontend — only confirm them
- Webhooks — Stripe calls YOUR server to confirm the outcome. Never trust the frontend redirect alone.
- Webhook signature verification — `stripe.webhooks.constructEvent(body, signature, secret)`

**Stripe Connect (specific to this project):**
- The difference between Direct charges and Destination charges
- The `stripeAccount` parameter on every API call that routes money to a tenant
- The Connect onboarding flow: `stripe.accountLinks.create()` → hosted UI → webhook confirms completion
- Why each tenant needs their own `stripeAccountId`

**Resources:** Stripe documentation is the best in the industry. Read the PaymentIntents guide and the Connect overview end-to-end.

---

### Stage 7 — Background Jobs
**Estimated time: 1 week**

**BullMQ concepts:**
- A **Queue** is a named list of jobs stored in Redis
- A **Worker** is a function that processes jobs from a queue
- Jobs are persistent — they survive server restarts because they live in Redis
- Job retries — BullMQ automatically retries failed jobs with configurable backoff
- Delayed jobs — `queue.add(data, { delay: 86400000 })` for 24-hour reminders
- Repeatable jobs — `queue.add(data, { repeat: { cron: '0 0 * * 1' } })` for weekly reports

---

### Stage 8 — Advanced Patterns in This Codebase
**Estimated time: ongoing**

**Multi-tenancy:**
- Row-level isolation — every query filtered by `tenantId`
- Subdomain-based routing — reading the `Host` header to identify the tenant
- The tenant middleware pattern — attach tenant context to every request before routes run

**Monorepos with pnpm workspaces:**
- The `pnpm-workspace.yaml` file declares which folders are packages
- `"@jsklr/shared"` in `package.json` references the local package, not npm
- TypeScript path aliases (`@/*`) map to `src/` for clean imports

**Zod at boundaries only:**
- Validate at `req.body` (incoming HTTP)
- Validate at environment variables (`config/env.ts`)
- Do NOT re-validate inside service functions called from routes that already validated

---

## The 20% That Runs 80% of This Project

If you had to prioritise ruthlessly, master these six things and you will understand what is happening in every file across the entire codebase:

| Priority | Technology | Why |
|---|---|---|
| 1 | **TypeScript** | Every single file uses it |
| 2 | **Fastify request lifecycle** | Every API call flows through this |
| 3 | **Prisma + PostgreSQL** | Every piece of data lives here |
| 4 | **Redux Toolkit + RTK Query** | All frontend state and data fetching |
| 5 | **JWT access + refresh token flow** | Every authenticated action depends on this |
| 6 | **Stripe PaymentIntent + webhook** | The entire payment confirmation chain |

Everything else — BullMQ, Resend, FullCalendar, Framer Motion, Twilio — is important but self-contained. Each can be learned independently in a day once the core six are solid.

---

## Quick Reference: Key Files by Concern

| Concern | File |
|---|---|
| Server entry point | `apps/backend/src/index.ts` |
| Fastify app wiring | `apps/backend/src/app.ts` |
| Environment validation | `apps/backend/src/config/env.ts` |
| Tenant isolation middleware | `apps/backend/src/middleware/tenant.ts` |
| Auth helpers (decorators) | `apps/backend/src/plugins/auth.ts` |
| Password hashing + JWT | `apps/backend/src/services/auth.service.ts` |
| Slot generation algorithm | `apps/backend/src/services/availability.service.ts` |
| Stripe webhook handler | `apps/backend/src/routes/webhooks/stripe.ts` |
| BullMQ job definitions | `apps/backend/src/jobs/queues.ts` |
| BullMQ job processors | `apps/backend/src/jobs/workers.ts` |
| Redux store assembly | `apps/web/src/store/index.ts` |
| RTK Query base + re-auth | `apps/web/src/store/api/baseApi.ts` |
| Auth state slice | `apps/web/src/store/slices/authSlice.ts` |
| Booking wizard state | `apps/web/src/store/slices/bookingFlowSlice.ts` |
| Root layout (Redux provider) | `apps/web/src/app/layout.tsx` |
| Customer booking page | `apps/web/src/app/book/page.tsx` |
| Dashboard overview | `apps/web/src/app/(dashboard)/dashboard/overview/page.tsx` |
| Shared Zod schemas | `packages/shared/src/schemas/` |
| Complete database schema | `apps/backend/prisma/schema.prisma` |
