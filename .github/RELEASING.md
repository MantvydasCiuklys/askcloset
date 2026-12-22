# Releases

Use the repository's `staging` branch for integration and `main` for production releases.

1. Work locally on `staging` or a short-lived branch. Target `staging` for feature pull requests. A Git hook from `npm install` runs `npm run verify` before each push. Run the [browser tests](../README.md#checks) before a release.
2. Push or merge to `staging`. Railway automatically builds the test service and stops if the type check or a unit test fails. Confirm the deployed commit and check the [test app](https://askcloset-test.up.railway.app).
3. Open a [release pull request](https://github.com/MantvydasCiuklys/askcloset/compare/main...staging?expand=1) from this repository's `staging` into `main`. Review the changes since the last release. The **Require staging source** check validates the exact branch name and repository. It does not check the Railway build.
4. Merge with a merge commit and keep the long-lived `staging` branch. Avoid squash and rebase merges for releases so future comparisons retain the shared history.

GitHub branch protection requires a pull request and the **Require staging source** check on `main`. No second reviewer is required.

## Dependencies

`overrides` in `package.json` replaces vulnerable packages that Expo SDK 54 pulls in for builds and, for `css-what`, native SVG styles. Remove each entry once an SDK upgrade brings a fixed version. `npm audit` still reports `tar` and `image-size`: their fixed versions break Expo's template extraction and Metro's image sizes. Both only read files from this repository or Expo's own templates during a build, and neither is in the deployed image. After changing an override, export both native bundles and run `npm run verify`.

## Production

Railway production builds from `main`. While preparing the domain, keep public routes disconnected and set `CLERK_ENVIRONMENT=production` and `RAILWAY_PRIVATE_MODE=true`. The process serves only `GET /healthz` with status `private`. Other requests receive HTTP 503. It skips Clerk, database initialization, storage and photo workers. Keep Railway's health check on `/healthz`.

Before opening traffic, configure a dedicated PostgreSQL database through `FORMA_DB`, an exact custom HTTPS origin in `CLERK_ALLOWED_ORIGINS` without a trailing slash, and the matching live `CLERK_PUBLISHABLE_KEY` for `clerk.<app-host>`. Use separate storage and live credentials. Set `RAILWAY_PRIVATE_MODE=false`, redeploy, and check that `/healthz` reports `ok` after startup. Verify authentication and access controls before launch. Set the flag back to `true` and redeploy to close application access again.

`npm run verify server` also checks the private process locally without credentials.
