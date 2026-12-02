# Enjora

Less scrolling. More enjoying.

Enjora helps people find others for real-world activities. The current build
contains the landing page and the first Supabase-backed application flows:
email/password and Google auth, an 18+ onboarding gate, profiles, activity
discovery, and host activity management.

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- A Supabase project

## Local setup

```sh
npm install
```

In PowerShell, create the local environment file:

```powershell
Copy-Item .env.example .env.local
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` using the
Supabase project URL and its public anon/publishable key. These browser values
are not secrets; never put a `service_role` key in a `VITE_` variable or
frontend file.

Apply
[`supabase/migrations/20261117000000_initial_profiles_activities.sql`](./supabase/migrations/20261117000000_initial_profiles_activities.sql)
once to the Supabase project using the SQL Editor or Supabase CLI. It creates
the initial profiles, private preferences, activities, avatar bucket, RLS
policies, and required database functions.

The later repair and feature migrations are not applied automatically by the
frontend. Review and apply them manually, in order, in the Supabase SQL Editor:

1. [`20261201000000_repair_public_activity_feed.sql`](./supabase/migrations/20261201000000_repair_public_activity_feed.sql)
   provides the sanitized public feed and private activity RPCs.
2. [`20261202000000_secure_activity_visibility_and_meeting_details.sql`](./supabase/migrations/20261202000000_secure_activity_visibility_and_meeting_details.sql)
   adds `activities.meeting_details` idempotently, preserves existing values,
   applies the 1000-character check, and refreshes the PostgREST schema cache.
   The constraint is validated; if existing data violates it, execution stops
   rather than altering or truncating that data.
3. [`20261203000000_enable_activity_membership.sql`](./supabase/migrations/20261203000000_enable_activity_membership.sql)
   adds the RLS-protected membership table and host/member RPCs.
4. [`20261204000000_harden_activity_visibility.sql`](./supabase/migrations/20261204000000_harden_activity_visibility.sql)
   keeps host-hidden activities out of membership summaries, blocks joining
   them, and prevents approving requests for hidden, cancelled, or past plans.
5. [`20261204000100_refresh_activity_membership_api.sql`](./supabase/migrations/20261204000100_refresh_activity_membership_api.sql)
   verifies that the activity membership table and RPCs already exist, confirms
   RLS and authenticated execution grants remain enabled, then asks PostgREST
   to reload its schema cache. It does not create or alter application data,
   tables, policies, or permissions; apply it after the membership and
   visibility migrations.
6. [`20261205000000_activity_cover_images.sql`](./supabase/migrations/20261205000000_activity_cover_images.sql)
   adds an optional activity cover path, a private Storage bucket with public
   activity and accepted-member reads plus host-only writes, and includes
   the cover path in the sanitized public activity feed. Review and apply this
   migration manually before deploying the matching cover-image frontend.
7. [`20261206000000_restrict_inactive_activity_details.sql`](./supabase/migrations/20261206000000_restrict_inactive_activity_details.sql)
   restricts accepted participants' private meeting and member-list access to
   currently published activities with visible hosts; hosts retain access to
   manage their own activity records.
8. [`20261207000000_restrict_inactive_activity_covers.sql`](./supabase/migrations/20261207000000_restrict_inactive_activity_covers.sql)
   restricts accepted participants' cover-image access to currently published
   activities with visible hosts. Hosts retain access to their own covers.
   Apply this after migrations 6 and 7; it is not applied automatically.
9. [`20261208000000_user_settings_notifications.sql`](./supabase/migrations/20261208000000_user_settings_notifications.sql)
   adds per-user theme and notification preferences plus private in-app
   notifications for join requests, membership changes, and activity updates.
   Notification rows are created only by database triggers and are visible
   only to their recipient. Apply this last, after migrations 1 through 8,
   before using Settings or Notifications.

Activity creation sends `meeting_details` explicitly, including `null` when
the field is blank, so migration 2 must be applied before creating or editing
activities with this frontend version. Joining and member-management features
require migrations 3 and 4; apply migration 5 afterward to refresh PostgREST's
cache if membership RPCs are missing from its schema cache.
Activity cover upload and rendering require migrations 6 and 8. Settings and
in-app notifications require migration 9.
No migration is run from the browser application.

In Supabase Authentication settings:

1. Keep email confirmation enabled. Set the Supabase **Site URL** to the
   public production site origin, and add the callback URLs used by this app
   under **Redirect URLs** (for example
   `http://localhost:5173/**` and `https://YOUR_PUBLIC_DOMAIN/**`). The Google
   callback includes an optional, validated in-app return path, so the allowed
   URL pattern must include the callback query string.
2. To enable Google sign-in, enable the Google provider in Supabase and set its
   client ID and secret there. In Google Cloud, add the Supabase project's
   `https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback` as an authorized
   redirect URI. The app callback is a separate URL and must be allowed in
   Supabase Redirect URLs.
3. If the Vercel production deployment uses a public custom domain, set
   `VITE_SITE_URL` to that HTTPS origin in the Vercel **Production**
   environment, then redeploy. Leave it unset locally. Preview deployments
   should use their own public origin or an explicitly configured public
   preview origin.
4. Ensure the production domain is assigned to the production deployment and
   is not blocked by Vercel Deployment Protection. Do not use a protected
   preview/deployment URL as the Supabase Site URL or OAuth callback target.
5. Configure a production SMTP provider in Supabase for dependable verification
   email delivery; the built-in email service has delivery and rate limits.
   Do not put SMTP credentials in this frontend project.
6. Keep only the Supabase URL and publishable/anon key in Vercel frontend
   environment variables. Never expose a `service_role` or secret key.

Then run:

```sh
npm run dev
```

## Checks

```sh
npm run lint
npm run build
```

## Visual system and ThreeUI

The authenticated application uses the shared Sublevel-inspired tokens in
`src/ds.css` and route-level refinements in `src/SublevelApp.css`. The
ThreeUI Community stylesheet is installed through `@designcodeio/threeui`.
The installed package version does not export a
`SublevelStudioLandingPage` renderer; its published `index.d.ts` exports other
Community components instead. Keep the existing landing-page bridge in
`src/shaders/landing-pages/` and its source document at
`public/landing-pages/sublevel-studio.html` so the original page and live
activity feed remain connected.

## Backend boundaries

- Browser operations use only the public anon/publishable key and rely on
  database Row Level Security.
- Email signup creates profiles via a database trigger; protected routes
  require a verified session, explicit adult confirmation, and completed
  onboarding.
- Profile updates use a database function so public and private profile fields
  are updated together.
- Activity reads and host-only create/edit/cancel operations are constrained
  by RLS. Join requests and membership management require the manual membership
  migration above. Messaging, notifications, and moderation are not implemented.
- Avatar files are private and scoped to their owner's storage folder.
- Activity cover files are private Storage objects. Public activity covers are
  signed for eligible published activities; hosts and accepted participants may
  read the currently assigned cover for their activities. Only hosts can upload
  or remove a cover. Activity cards display only the host-uploaded photo; when
  none is assigned, they show a neutral "venue photo not added" placeholder.

This frontend is configured for the Supabase project in the local environment.
Database migrations are intentionally manual: verify the project and review
each SQL file before applying it. Email confirmation, OAuth providers, and
redirect URLs must also be configured in Supabase Auth for the corresponding
sign-in flows.
