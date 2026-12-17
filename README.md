# Cohere Beauty · I Street Rally Point

Deploy this copy from a new private GitHub repository to a new Vercel project.
Use a separate I Street Firebase project so the roster, PINs, active drill and
history are independent of F Street.

## Firebase and Vercel setup

1. Create the Firebase project, enable Authentication and Firestore, and publish
   this repository's `firestore.rules` in the Firebase console.
2. Add a Firebase web app and set these Vercel production variables from its web config:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
3. Set `FIREBASE_SERVICE_ACCOUNT_KEY` to the I Street service account JSON.
   Generate separate secrets for `PIN_HASH_SECRET` (at least 32 characters)
   and `SETUP_SECRET` (at least 16 characters).
4. Assign each roster member a fire rally zone when adding them. Admins can
   correct a zone from the roster. Fire uses Zones 1–3 and tornado uses the
   Tunnel Under Building. A lead can switch from their zone to all zones.
5. Use Node.js 24.x and the Vercel install command
   `pnpm install --no-frozen-lockfile`, as for the original app. Redeploy
   after changing public environment variables.
6. Open `/setup` to create the first I Street admin. Remove the setup secret
   from Vercel and redeploy after setup. Add I Street leads and roster entries.
   Review the inherited team list in `lib/teams.ts` against I Street departments.

Run a test drill with two devices before rollout. Verify live counts, lead
start and close, and access to the completed report from an admin account.
