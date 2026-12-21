# AskCloset web sign-in

For local sign-in put the three settings below in the ignored `.env.clerk.local` file. Follow the [setup instructions](README.md#run-locally), running `npm run dev:clerk` in place of `npm start`. This binds to the configured loopback origin and runs a separate PostgreSQL cluster under `data/clerk-development` on port 25498 by default. Use synthetic data.

| `CLERK_ENVIRONMENT` | `CLERK_PUBLISHABLE_KEY` | `CLERK_ALLOWED_ORIGINS` |
| --- | --- | --- |
| `development` | AskCloset development key (`pk_test_`) | `http://localhost:5044` |
| `test` | AskCloset development key (`pk_test_`) | Exact HTTPS origin of the Railway test service |
| `production` | AskCloset production key (`pk_live_`) | Exact custom HTTPS origin with the Clerk issuer at `clerk.<site-host>` |

Use one origin without paths, trailing slashes or wildcards. The URL `https://askcloset-test.up.railway.app` belongs to Railway test and uses `CLERK_ENVIRONMENT=test`. Each Railway environment needs its own PostgreSQL database via `FORMA_DB`. Keep `AZURE_STORAGE_CONNECTION_STRING` unset or use separate storage accounts, since the container name is fixed. Leave `EXPO_PUBLIC_API_URL` unset for same-origin web access. No Clerk server secret is required.

## Modes and ownership

- The existing device demo uses `X-Wardrobe` only when all three Clerk variables are absent on an unactivated database. Never expose this legacy mode as a public service. Invalid or partial settings fail startup. First activation records the Clerk issuer in PostgreSQL. Removing the configuration or substituting another instance then fails startup too.
- The API derives the issuer and public signing-key endpoint from the configured publishable key. It checks the signature, issuer, signed origin, time bounds, session and user identifiers, and rejects impersonation and non-active status. Clerk can omit the status on ordinary sessions. The server verifies short-lived tokens locally. A previously issued token may remain valid until expiry after logout or revocation. See [Clerk token claims](https://clerk.com/docs/guides/sessions/session-tokens) and [verification](https://clerk.com/docs/guides/sessions/manual-jwt-verification).
- Account ownership is a digest of issuer plus subject. Profiles and emails never grant access. The API scopes photos and metadata to this owner. Azure containers must remain private. Guest samples and local edits use separate browser keys and never sync. Clean account data loads from the server at sign-in. Pending edits remain on this device under the account scope until acknowledged. A stale revision cannot overwrite a newer wardrobe. A conflict lets the user retain edits locally or explicitly discard those edits to reload the cloud copy. Use one editing tab per account. Close other tabs before transfer or conflict resolution.
- In the original browser, sign in and confirm the displayed account before choosing **Move my wardrobe and photos**. The client sends the original device credential only after consent. PostgreSQL commits the unique device claim, wardrobe and all photo ownership together. Existing blob names stay unchanged. Pending local edits take priority over an older cloud snapshot. With no pending edits, an existing cloud wardrobe takes priority over cached metadata. A local-only wardrobe can also be transferred. A pre-existing account wardrobe blocks transfer. No automatic merge occurs.
- The original key is retired only on commit. Lost responses are safe to retry from the same account. Another account cannot claim the key. If the user skips transfer, the key remains on the original device. Reload before saving a different account wardrobe to reconsider. Clearing browser data loses an untransferred key. Recovery requires the original credential, so a shared browser is a trusted device. Never copy a key into a chat, URL or ticket.

## Local checks

Use Node 24, .NET 10, Python and the dependencies in the [README](README.md). Run `npm run check`, `npm test`, `npm run build` and `npx expo export --platform ios --platform android --output-dir data/native`. With an isolated legacy server running, point `FORMA_URL` at its loopback URL and `CHROMIUM` at a local Chromium executable. Run `python scripts/check_browser.py`. The account suite simulates the Clerk browser SDK and API. No provider sign-in occurs in this suite.

For signed-token and migration tests, provision an empty, disposable local PostgreSQL database `askcloset_tests` owned by a dedicated local user `askcloset_test` with permission to create schemas. Supply its local password through `PGPASSWORD` and port through `PGPORT` (default `25496`). Run `dotnet run --project tests/ClerkTests -c Release`. The harness binds Kestrel to loopback, uses generated RSA keys and simulated JWKS, creates a unique schema and removes only that schema. It ignores `FORMA_DB`, live storage credentials and Clerk settings.

For a real sign-in check, run `npm run dev:clerk` and open the configured origin. Test guest browsing, an original-device transfer, an account switch, recovery in a second browser, photo isolation and logout. Never use a production database or real user wardrobe for this rehearsal.

## Activation and rollback

1. Obtain deployment approval. Verify the Personal workspace and AskCloset service, Git source and exact pilot origin. Confirm the AskCloset development instance and verified email-code settings. Leave the existing Railway URL and all storage settings intact.
2. Pause writes and drain older app versions and in-flight requests. Make a consistent PostgreSQL backup with `pg_dump -Fc` through a secure connection profile. Include `wardrobes`, `photos` and any prior auth tables. If Azure storage is configured, protect matching private blob versions. Verify a restore in a separate disposable database and compare row counts and a synthetic photo round trip. Preserve original clients and their device keys until users transfer.
3. Deploy the reviewed version with the approved settings. Startup adds nullable `wardrobes.revision`, `wardrobe_claims(device, account)` and `wardrobe_auth(singleton, issuer)` idempotently. It does not mass-transfer wardrobes. Do not serve old device clients concurrently with the activated service. Verify the published config, a signed-in test user, denied guest writes, denied cross-account photo reads and a failed transfer before reopening writes.
4. To roll back, first pause writes again and back up the post-activation state. If there are no claims or account-owned wardrobes or photos, restore the verified pre-activation backup or remove only the activation marker in a reviewed maintenance transaction before reverting settings. The additive column and tables can remain. To reverse schema changes, remove only empty, unused auth tables and the unused revision column after reverting code, confirming no account data exists and retaining backups.
5. After any transfers or account writes, preserve the issuer pin, claims and owner mappings. Prefer a previous compatible build or a forward fix. Keep access closed until reconciled if none is available. Restoring an old backup alone loses subsequent changes and may revive old credentials. Never remove claims or re-enable the old device-only binary as an automatic rollback.

## Native and production limits

With the pilot enabled, iOS and Android use a separate local demo. They do not send the original key, open Clerk web scripts or sync private photos. Native device wardrobes stay untouched. Do not enable the pilot for existing native users who need continued access until secure native Clerk sign-in, token storage, deep-link and origin handling, an original-device transfer flow and physical-device tests are ready. Native export and a simulated mode-selection test do not validate device behavior.

For public use, provision a separate production instance with the correct domain, redirect and email settings. Start on fresh storage or plan a reviewed issuer and identity migration. Plan session revocation and account deletion handling, quota controls, retention and orphan-photo cleanup. Rehearse restores and native access before opening public traffic.
