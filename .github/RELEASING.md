# Releases

Use the repository's `staging` branch for integration and `main` for production releases.

1. Work locally on `staging` or a short-lived branch. Target `staging` for feature pull requests.
2. Push or merge to `staging`. Railway automatically builds the test service. Confirm the deployed commit and check the [test app](https://askcloset-production.up.railway.app).
3. Open a [release pull request](https://github.com/MantvydasCiuklys/askcloset/compare/main...staging?expand=1) from this repository's `staging` into `main`. Review the changes since the last release. The **Require staging source** check validates the exact branch name and repository. It does not check the Railway build.
4. Merge with a merge commit and keep the long-lived `staging` branch. Avoid squash and rebase merges for releases so future comparisons retain the shared history.

GitHub branch protection requires a pull request and the **Require staging source** check on `main`. No second reviewer is required.

Railway production is staged. Merging this setup does not activate the production service. Before the first release, configure the separate live Clerk instance and production origin, then review the Railway production configuration for `main`. Never copy development keys or test databases into production.
