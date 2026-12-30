# Roles & Permissions — NIR Platform

> Extra file (not in the original doc set) — added because the 14-value `Role` enum drives
> guards in the API, `roles` columns in the DB, and nav/gating in the frontend, and having that
> cross-cutting matrix in three separate places invites drift. Update this whenever a role is
> added, renamed, or its permissions change, and cross-check the other three docs still agree
> with it.

## Why 14, not 12

The README and SRS describe **12 user classes**. The `Role` enum in
`apps/api/prisma/schema.prisma` currently has **14 values** — two more than originally scoped:
`PRELIMINARY_REVIEWER` and `AUTHENTICITY_REVIEWER` were split out of what was likely a single
"reviewer" concept during development (see migrations `add_preliminary_reviewer`,
`add_due_diligence_reviewer`, and the same-day rename `rename_due_diligence_to_authenticity_reviewer`
in [DATABASE.md](DATABASE.md#migrations)). Two of the 12 SRS classes need no `Role` value at all:
**Public Viewer** (no account — unauthenticated access) and **Stakeholder/Partner** (no
SRS-defined actions beyond public browsing).

Account-recovery routes (`POST /auth/password/forgot|verify-code|reset`, 2026-11-18) are
`@Public()` like the rest of `/auth`: possession of the account's email/phone (via the OTP) is the
authorization, not a role. They work for any **active** account regardless of its roles
(admins included); inactive accounts get 403.

**Participants & messaging** (`/admin/outreach/*`, `/dashboard/admin/outreach`, 2026-11-18) —
`PLATFORM_ADMIN` and `SYSTEM_ADMIN` only (class-level `@Roles` on the controller; nav item uses
`ADMIN_ROLES`; the page also shows "admins only" to anyone else). Sending bulk email/SMS
additionally requires, for each send, a one-time code delivered to the acting admin's own
email/mobile. The participant .xlsx export does **not** need a code (admin role + 10/min throttle
only; corrected 2026-12-03 against `outreach.controller.ts`). Everything is audit-logged (`CHALLENGE_PARTICIPANTS_EXPORTED`,
`BULK_MESSAGE_OTP_SENT`, `BULK_MESSAGE_QUEUED`, `BULK_MESSAGE_BLOCKED_DUPLICATE`,
`BULK_MESSAGE_FINISHED`).

## Role matrix

| Role | Demo account | Dashboard route | Primary API guard groups | Notes |
|---|---|---|---|---|
| `INNOVATION_SUBMITTER` | innovator1/2/3@nir.gov.bd | `/dashboard/innovations` | `innovations` (own records), `POST /challenges/:slug/submissions` (2026-11-10 — any authenticated user with an `Innovator` profile; not a `@Roles` guard) | Granted to every self-registered user automatically. General `/submit` is subject to the admin's general-submission switch |
| `INSTITUTIONAL_COORDINATOR` | coordinator@nir.gov.bd | `/dashboard/moderation` | `innovations` moderation queue, `evaluations` panel assignment, `funding` EOI/agreements | Also appears in `pipeline` class-level roles. Sole owner of the "Moderation" sidebar link — it was removed from Platform Admin's nav (see Notes on `PLATFORM_ADMIN` below) |
| `EXPERT_EVALUATOR` | evaluator@nir.gov.bd, evaluator2/3/4@nir.gov.bd | `/dashboard/evaluations` | `evaluations` (scoring), `funding` referrals, `mentorship` matches | Specialization tracked via `User.evaluatorCategoryIds`; 4 seeded accounts so month-wise demo shortlist history has enough unique (innovation, evaluator) pairs — see [ROADMAP.md](ROADMAP.md) |
| `PRELIMINARY_REVIEWER` | preliminary@nir.gov.bd | `/dashboard/preliminary-review` | `innovations` preliminary-review-queue, `review-comments` | Specialization via `User.preliminaryReviewerCategoryIds` |
| `AUTHENTICITY_REVIEWER` | authenticity@nir.gov.bd | `/dashboard/authenticity-review` | `innovations` authenticity-review-queue, `review-comments` | Specialization via `User.authenticityReviewerCategoryIds`; renamed from "Due Diligence Reviewer" |
| `INVESTOR` | investor@nir.gov.bd | `/dashboard/investor` | `funding` (EOI, referrals-received) | Self-service opt-in role; sign-up form optionally collects `binNumber` + `sectorInterestIds` too. Since 2026-11-15 every self-service role is **active immediately** after the registration OTP is verified (no admin approval) |
| `MENTOR` | mentor@nir.gov.bd | `/dashboard/mentor` | `mentorship` (matches, sessions, activity logs) | Self-service opt-in role; sign-up form optionally collects `bio` + `availability` + `expertiseTagIds` too |
| `MINISTRY_FOCAL_POINT` | ministry@nir.gov.bd | `/dashboard/ministry` | `ministries` (submissions, reports) | Self-service opt-in role; tied to one `Ministry`; sign-up form optionally collects a `title` too. **Open question (2026-11-15):** with OTP auto-activation, anyone who verifies an email/phone gets this role for the ministry they pick, with no human check — see [ROADMAP.md](ROADMAP.md#known-issues) |
| `INNOVATION_MANAGER` | manager@nir.gov.bd | `/dashboard/pipeline` | `pipeline` (class-level), `funding` disbursements, `reporting` fund-utilization | |
| `POLICY_OBSERVER` | policy@nir.gov.bd | `/dashboard/reports` | `reporting` (KPIs, service analytics, university statistics, export), `ministries` validation | Read-heavy / oversight role |
| `PLATFORM_ADMIN` | admin@nir.gov.bd | `/dashboard/admin`, `/dashboard/admin/evaluations` (+ `/dashboard/admin/evaluations/:innovationId` detail/approval page), `/dashboard/admin/approvals`, `/dashboard/admin/repository` | almost everything — CMS CRUD, user management (incl. the all-users .xlsx download, `GET /users/export`, 2026-12-10 — shared with `SYSTEM_ADMIN`, audit `USERS_EXPORTED`), reference data, `innovations` Recognition/Mentor/Fund approval (`PATCH /innovations/:id/approval`), Repository Management (publish/unpublish, media replace/remove, activity log — `GET/PATCH /innovations/admin/*`, `:id/activity-log`, `:id/attachments/:attachmentId`) plus complete innovation submission `.xlsx/.csv` export (`GET /innovations/admin/submissions/export`, audit `INNOVATION_SUBMISSIONS_EXPORTED`, and role-gated attachment downloads), **submit & publish own innovations directly** (`POST /innovations` without an Innovator profile + `POST /innovations/:id/publish`, 2026-11-04 — shared with `SYSTEM_ADMIN`; "My innovations" now also shows in the admin sidebar for this), **edit any innovation at any status, including their own published ones** (`PATCH /innovations/:id` + the Edit button on "My innovations" / the manage page, 2026-11-17 — shared with `SYSTEM_ADMIN`; challenge submissions excluded in the UI), **challenge management + form builder** (`GET /challenges/admin[/:id]`, `POST/PATCH/DELETE /challenges`, `PUT /challenges/:id/form` — `PLATFORM_ADMIN` only, same guard as the old CMS challenge CRUD), **general-submission switch + submission monitoring** (`PATCH /settings/submission`, `GET /submissions`, `/dashboard/admin/submissions` — shared with `SYSTEM_ADMIN`, 2026-11-10); bypasses the general-submission switch | The de facto superuser role in practice. Sidebar no longer shows "Moderation" for this role (Institutional Coordinator only) even though the backend guard still permits `PLATFORM_ADMIN` on the moderation-queue endpoints — a deliberate nav-only change, not an access revocation |
| `SYSTEM_ADMIN` | admin@nir.gov.bd (holds both) | `/dashboard/admin`, `/dashboard/admin/repository` | user management (incl. `GET /users/export`, 2026-12-10), some reporting, `innovations` Recognition/Mentor/Fund approval (shares the guard with `PLATFORM_ADMIN`), Repository Management (shares the same guard as `PLATFORM_ADMIN`, added 2026-08-17 — also newly added to the generic `PATCH /innovations/:id/status` guard alongside it, closing a prior gap where `SYSTEM_ADMIN` alone couldn't use that endpoint), and complete innovation submission `.xlsx/.csv` export plus role-gated attachment downloads | Also shares admin "Submit & publish" (`POST /innovations/:id/publish`, 2026-11-04), the general-submission switch and submission monitoring (`/dashboard/admin/submissions`, 2026-11-10) with `PLATFORM_ADMIN` — but **not** challenge CRUD/form builder, which stay `PLATFORM_ADMIN`-only. Narrower than `PLATFORM_ADMIN` in current guard usage — mostly overlaps it |
| `PUBLIC_VIEWER` | *(default for new `User` rows, not really "used")* | none | none — this is the *absence* of a real role | Also the schema default for `User.roles` |
| `STAKEHOLDER_PARTNER` | stakeholder@nir.gov.bd | none | none | No SRS-defined actions beyond public browsing — this account exists purely so the role has a working demo login |

## How permissions are actually enforced

Permissions are **not** stored as a permission list — they're implicit in which `@Roles(...)`
decorators guard which NestJS routes (full detail in [API.md](API.md)), plus which nav items each
role sees in `dashboard-shell.tsx`'s `NAV_ITEMS` (frontend gating is convenience, not security —
the real enforcement is always server-side via `RolesGuard`). A user can hold **multiple roles**
simultaneously (`Role[]` on `User`), which is how the self-service Investor/Mentor/Ministry roles (not selectable at sign-up since
2026-11-16 — registration creates Innovation Submitters only; see API.md `POST /auth/register`)
stack on top of the base `INNOVATION_SUBMITTER` role.

**Reviewer actions (`PATCH /innovations/:id/status`), fixed 2026-11-12.** A non-senior reviewer
acts as whichever review stage the submission is **currently in**:

| Submission status | Who can act (non-senior) | Allowed targets | Category check |
|---|---|---|---|
| `UNDER_REVIEW` | `PRELIMINARY_REVIEWER` | `AUTHENTICITY_REVIEW` (Longlist), `REJECTED` | `preliminaryReviewerCategoryIds` |
| `AUTHENTICITY_REVIEW` | `AUTHENTICITY_REVIEWER` | `SHORTLISTED` (Midlist), `REJECTED` | `authenticityReviewerCategoryIds` |
| anything else | nobody below senior | 403 "not at a review stage you can act on" | — |

So one person **can hold both reviewer roles** and handle both stages. Before the fix, each role
was checked independently, and such a user got 403 on every action. Senior roles
(`PLATFORM_ADMIN`, `SYSTEM_ADMIN`, `INSTITUTIONAL_COORDINATOR`, `INNOVATION_MANAGER`) skip these
stage and category checks and are limited only by `ALLOWED_TRANSITIONS`. A reviewer's note is
saved as a `ReviewComment` under the stage they acted at.

When adding a new role or changing what one can do:
1. Update the `Role` enum in `schema.prisma` (+ migration) and `packages/shared/src/enums.ts`.
2. Update the relevant `@Roles(...)` decorators in `apps/api/src/**/*.controller.ts`.
3. Update `NAV_ITEMS` / `ROLE_CARDS` in the frontend (`dashboard-shell.tsx`, `dashboard/page.tsx`).
4. Update this table, and the role's row in [API.md](API.md) if its guarded endpoints changed.
