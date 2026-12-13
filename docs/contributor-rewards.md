# Contributor Pro credits

The [public terms](../CONTRIBUTING.md#claim-your-month-of-pro) cover one calendar month of hosted Pro per merged PR. This process uses the existing temporary-access fields. It requires a maintainer with hosted Appwrite Console access. No production credentials belong in CI or a contributor’s fork.

## Verify the claim

1. Find the contributor’s private request from their hosted account address. Check the account against Appwrite Auth and its corresponding `users.auth_id`.
2. Confirm the author using the [GitHub CLI](https://cli.github.com/) and Node 24. Run the preview below with the PR number. It reads the upstream repository and checks that GitHub recorded a merge into `main`.
3. Send a one-use **claim reference** by email and ask the PR author to post that reference in a comment on the merged PR. It must be unrelated to account authentication. Match the commenter to the PR author. Do not publish an email address or account ID.
4. Use one designated operator and a private claim log keyed by canonical PR URL. Check for prior claims, reserve the URL and record the hosted user ID. If already credited, confirm the saved result without applying it again. If the base plan is Pro, mark the credit as reserved for later use.

## Apply the credit

```sh
# Replace 123 with the merged PR number.
node scripts/contributor-reward.mjs 123
# If plan_trial_until already has a value, pass the exact current timestamp.
node scripts/contributor-reward.mjs 123 2028-01-31T12:00:00.000Z
```

The script previews the author, URL and expiry. It cannot edit accounts. One calendar month starts at the later of activation and the existing expiry, in UTC. A missing target day becomes the last day of the target month.

- Re-read the hosted user record immediately before activation. Recalculate if the timestamp changed. Save the old and intended expiry in the private log before editing, so an interrupted claim can be reconciled.
- In Appwrite TablesDB, update that row’s `plan_trial_until` to the previewed ISO timestamp, `trial_granted_by` to your numeric admin user ID and `plan_updated_at` to the current UTC timestamp. Leave `plan` unchanged. The standard seven-day trial button is a different program.
- Read back the row, mark the claim credited and confirm the expiry privately. The contributor can check their quota after refreshing the hosted app. A temporary grant uses Pro quotas until the cutoff, then falls back to the base plan.

Keep the log outside the repository. If the log and account disagree, reconcile the previous operation before granting another month.
