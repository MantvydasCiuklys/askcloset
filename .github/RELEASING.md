# Releases

Use the repository's `staging` branch for integration and `main` for production releases.

1. Work locally on `staging` or a short-lived branch. Target `staging` for feature pull requests.
2. Push or merge to `staging`. Railway automatically builds the test service. Confirm the deployed commit and check the [test app](https://askcloset-production.up.railway.app).
3. Open a [release pull request](https://github.com/MantvydasCiuklys/askcloset/compare/main...staging?expand=1) from this repository's `staging` into `main`. Review the changes since the last release. The **Require staging source** check validates the exact branch name and repository. It does not check the Railway build.
4. Merge with a merge commit and keep the long-lived `staging` branch. Avoid squash and rebase merges for releases so future comparisons retain the shared history.

GitHub branch protection requires a pull request and the **Require staging source** check on `main`. No second reviewer is required.

Railway production builds from `main`. While preparing the domain, keep public routes disconnected and set `CLERK_ENVIRONMENT=production` and `RAILWAY_PRIVATE_MODE=true`. The process serves only `GET /healthz` with status `private`. Other requests receive HTTP 503. It skips Clerk, database initialization, storage and photo workers. Keep Railway's health check on `/healthz`.

Before opening traffic, configure a dedicated PostgreSQL database through `FORMA_DB`, an exact custom HTTPS origin in `CLERK_ALLOWED_ORIGINS` without a trailing slash, and the matching live `CLERK_PUBLISHABLE_KEY` for `clerk.<app-host>`. Use separate storage and live credentials. Set `RAILWAY_PRIVATE_MODE=false`, redeploy, and check that `/healthz` reports `ok` after startup. Verify authentication and access controls before launch. Set the flag back to `true` and redeploy to close application access again.

Run `dotnet build server -c Release` followed by `node --test tests/private-railway.mjs` to check the private process locally without credentials or a database.
