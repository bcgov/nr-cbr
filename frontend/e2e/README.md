# CBR end-to-end tests (Playwright)

The suite signs in once as an IDIR user (the `setup` project, `auth.setup.ts`), saves the session to
`e2e/.auth/user.json` (gitignored), and starts every other test from it. It runs against a real
environment — local dev, a PR preview or TEST — and its backend and Oracle data.

**The signed-in specs are read-only, except `inventory-write.spec.ts`.** The others open screens,
run searches and check validation; they never save, upload, delete or approve. Their add forms are
filled only far enough to show validation, inline edits are cancelled, and the one report actually
produced is a single structure's Structure Detail Report. A step that needs a record the environment
does not have skips with a reason.

**`inventory-write.spec.ts` writes, and cleans up after itself.** It adds a site and a culvert
through the UI, edits the site, adds a comment and a document, then deletes the structure and the
site through Structure Search and Site Search. Every record is registered for an API delete as soon
as its key is known, and that cleanup runs whether the test passes or fails
(`helpers/api.ts` `CleanupStack`); if it cannot delete something, the test fails and names it.
Records are named `E2E…` (Site # and Structure #), so a leftover is easy to find. It is never
retried, since a retry would create a second set.

- **No seed data.** The site needs a road LRMOPS knows, which a test cannot create, so the spec
  borrows the Project File ID# and Br. of an existing crossing site whose road lies in one district.
  It skips if none of the first 25 sites has one.
- **No inspections.** An inspection created in the app (In Progress or Submitted) can never be
  deleted, only an offline one can, and it would pin its structure and site in place too. So
  inspections stay read-only + validation.
- **Account.** It needs `CBR_LEVEL_2`, `CBR_PENG` or `CBR_INSPECTION_REVIEWER` (the delete
  capability), and skips without one. `CBR_ADMIN` cannot delete.
- **Virus scan.** The uploaded document is a tiny clean PDF, so the deployed environment's ClamAV
  must be reachable for the upload to succeed.

| Spec | Signed in | What it checks |
|---|---|---|
| `smoke.spec.ts` | no | the frontend serves the landing page |
| `landing.spec.ts` | no | landing page, cover image, fonts, Request access, both sign-in buttons reach the realm with the right broker hint |
| `routing.spec.ts` | no | Not Found for unknown and protected paths, `/authCallback` is not the catch-all, `/config.js` is served |
| `navigation.spec.ts` | yes | lands on Dashboard, bulletin, header and profile, the side nav **for the account's role**, section redirects, Not Found and Unauthorized |
| `inventory.spec.ts` | yes | Site and Structure Search (validation, results, opening a record), a site and a structure (every tab, documents), Add Site and Add Structure validation |
| `inspections.spec.ts` | yes | Inspection Search (month validation, results), an inspection's tabs and status history, Add Inspection validation |
| `reports.spec.ts` | yes | all eleven reports render with their output buttons; malformed criteria are refused before any request; a Structure Detail Report PDF downloads |
| `admin.spec.ts` | yes | Bulletin Message for CBR_ADMIN (validation, Cancel restores); Unauthorized for anyone else |
| `inventory-write.spec.ts` | yes | **writes**: Add Site, edit site, Add Structure (culvert), a comment, a document, then deletes the structure and the site |

What a spec expects depends on the test account's roles, read from its token
(`helpers/session.ts`): the menu entries, the edit and delete controls, and whether the add forms
and Bulletin Message are tested at all.

## Running locally

```bash
cd frontend
E2E_BASE_URL=https://<host> npm run e2e:login   # opens a browser: sign in with IDIR and MFA
E2E_BASE_URL=https://<host> npm run e2e         # runs the suite with that session
```

`E2E_BASE_URL` defaults to `http://localhost:3000`. The session is reused for 20 minutes after the
last test (the realm's refresh token lives about 30); after that, run `npm run e2e:login` again. A
test that fails with "the saved session has expired" means exactly that.

One spec: `npm run e2e -- inventory`. Anonymous specs only, without signing in:
`npm run e2e -- landing routing smoke --no-deps`.

## Unattended sign-in (CI)

With `E2E_IDIR_USER`, `E2E_IDIR_PASSWORD` and `E2E_IDIR_TOTP_SECRET` set, the setup project signs in
on its own and answers the Entra MFA prompt with a generated authenticator code (`totp.ts`), per BC
Gov SSO's [Automating MFA with TOTP](https://bcgov.github.io/sso-docs/advanced/automating-mfa-totp).
CI reads them from repository secrets of the same names (`.github/workflows/reusable-tests.yml`,
called from `pr-open.yml` and `merge.yml`).

To get the secret, sign in as the test account at <https://mysignins.microsoft.com/security-info>,
then **Add sign-in method → Microsoft Authenticator → Set up a different authentication app → Can't
scan QR code?** and copy the **Secret key** (spaces and case do not matter). Finish the registration
by entering one generated code so the method is enrolled; making it the account's default method is
the most reliable.

**The secret is the second factor itself.** Keep it in a masked repository secret only — never in the
repo, a committed `.env` or a log. The setup project runs with trace and screenshots off and types
the password and code without them reaching the HTML report, and CI never records traces, because
CI uploads that report as an artifact.

## Account

The E2E IDIR account needs a CBR role in FAM. Any role works; a role with more capabilities
(Level 2 or above, or CBR_ADMIN for the bulletin) runs more of the suite.
