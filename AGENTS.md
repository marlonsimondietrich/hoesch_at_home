## Website delivery

Use a working branch and a pull request against `main`. Run the project tests, audit every lockfile and review the exact diff before merging. Changes to the candidate invalidate earlier checks.
The Website action checks pushes. For trusted project branches a successful PR builds a separate password-protected static review. A merge refreshes the protected customer preview only. Never include credentials in a PR, artifact or URL. Validate anonymous denial and authenticated content against the commit. For forks and automation accounts, validate on a reviewed internal branch before integration.
Release only through a manual, commit-specific workflow after recorded approval of the exact target and revision. Preserve content, rights, privacy and mail safeguards. If any hosting integration publishes on push or merge, block integration until it is decoupled. Use the existing live service only after its release adapter is configured and reviewed.

Before merging and after integration, run the trusted operator check outside Actions. Use node .github/scripts/verify-access.mjs with the PR number and GitHub merge-test SHA, then with main and the actual merge SHA. Feed the protected three-line access file (origin, username, password) on stdin. Never write credentials to logs or source control. The shared PR gateway rejects another selection with HTTP 409 while a PR cookie is active. Use a separate browser profile for side-by-side reviews. The customer preview always uses a separate host.

Supply the SHA-256 values for index.html in this order as additional arguments to verify-access.mjs. Take them from the VP_CONTENT records of the successful checks job for that exact SHA. Never use digests obtained from the preview endpoint itself.
