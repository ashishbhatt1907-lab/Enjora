# Enjora — Database Setup Instructions

## How to apply migrations to your Supabase project

### Step 1 — Open Supabase SQL Editor

1. Go to https://supabase.com/dashboard
2. Select your project (URL: `aljysnqxkmqvdsfgrnbu.supabase.co`)
3. Click **SQL Editor** in the left sidebar
4. Click **+ New query**

---

### Step 2 — Check what's already been applied

Run this query first to see what tables exist:

```sql
SELECT tablename 
FROM pg_tables 
WHERE schemaname = 'public' 
ORDER BY tablename;
```

**If you see `activities`, `profiles`, `profile_preferences`, `activity_members` →** migrations 1 and 2 are applied. Skip to Step 4.

**If the table list is empty →** apply all three migrations in order (Step 3).

---

### Step 3 — Apply migrations 1 and 2 (only if NOT already applied)

Open each file and paste its full contents into the SQL Editor, then click **Run**:

- `migrations/20261117000000_initial_profiles_activities.sql`
- `migrations/20261118000000_activity_joining.sql`

---

### Step 4 — Apply migration 3 (always apply this)

Open `MIGRATION3_ONLY.sql` (in this `supabase/` folder) and paste its full contents into the SQL Editor, then click **Run**.

This migration:
- Re-applies all column-level grants (idempotent — safe to run again)
- Creates `list_public_activities()` — needed for the public landing page feed
- Creates `can_create_activity()` — preflight check before form submit
- Creates `get_my_account_state()` — diagnostic function for debugging

---

### Step 5 — Verify the migrations worked

Run this verification query:

```sql
-- Check tables exist
SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;

-- Check functions exist
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' ORDER BY routine_name;

-- Check grants
SELECT grantee, table_name, privilege_type 
FROM information_schema.role_table_grants 
WHERE table_schema = 'public' 
ORDER BY table_name, grantee;
```

You should see:
- Tables: `activities`, `activity_members`, `profile_preferences`, `profiles`
- Functions: `can_create_activity`, `get_activity_meeting_details`, `get_activity_summary`, `get_my_account_state`, `handle_new_user`, `leave_activity`, `list_activity_members`, `list_public_activities`, `request_activity_join`, `respond_to_activity_request`, `save_my_profile`, `set_updated_at`, `validate_activity_write`
- Grants: `authenticated` role on all tables

---

### Step 6 — Test activity creation

After applying migrations:

1. Run the app (`npm run dev`)
2. Sign up for a new account
3. Complete onboarding
4. Go to **Create a Plan**
5. Fill in the form and submit
6. Check the browser console — you will now see the real Supabase error if anything fails

---

## Troubleshooting

### "The activity could not be saved" / FK violation

This means the `handle_new_user()` trigger didn't create a `profiles` row when you signed up.

Fix: Run this in the SQL editor after signing up:

```sql
-- Replace 'YOUR-USER-ID' with the actual UUID from Supabase Auth > Users
INSERT INTO public.profiles (id, full_name, username)
VALUES ('YOUR-USER-ID', 'Your Name', 'yourusername')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profile_preferences (user_id, adult_confirmed_at, onboarding_completed_at)
VALUES ('YOUR-USER-ID', now(), now())
ON CONFLICT (user_id) DO NOTHING;
```

### "permission denied for table activities"

This is **expected** for unauthenticated (anon) requests. It is NOT an error in your app.
The anon role intentionally has no direct table access. All public data goes through 
the `list_public_activities()` security-definer function.

### RLS blocking INSERT

The INSERT policy requires `adult_confirmed_at IS NOT NULL AND onboarding_completed_at IS NOT NULL`.
If you skip onboarding, activities cannot be created. The app's `ProtectedRoute` should
redirect to `/onboarding` before this happens.

To manually mark a user as onboarded (SQL Editor):
```sql
UPDATE public.profile_preferences
SET adult_confirmed_at = now(), onboarding_completed_at = now()
WHERE user_id = 'YOUR-USER-ID';
```
