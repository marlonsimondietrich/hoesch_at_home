## Website delivery

Use a working branch and a pull request against `main`. Run the project tests, audit every lockfile and review the exact diff before merging. Changes to the candidate invalidate earlier checks.
The Website action checks pushes. For trusted project branches a successful PR builds a separate password-protected static review. A merge refreshes the protected customer preview only. Never include credentials in a PR, artifact or URL. Validate anonymous denial and authenticated content against the commit. For forks and automation accounts, validate on a reviewed internal branch before integration.
Release only through a manual, commit-specific workflow after recorded approval of the exact target and revision. Preserve content, rights, privacy and mail safeguards. If any hosting integration publishes on push or merge, block integration until it is decoupled. Use the existing live service only after its release adapter is configured and reviewed.
