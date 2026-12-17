# Security policy

## Reporting a vulnerability

Please **don't open a public issue** for a security problem.

Report it privately through GitHub instead: open the repository's **Security** tab and choose **Report a vulnerability**. Include what you found, how to reproduce it and what an attacker could do with it.

You can expect:

- an acknowledgement within 3 working days;
- an assessment and a plan within 10 working days;
- credit in the fix's release notes, if you'd like it.

Please give us a reasonable time to fix the problem before you disclose it.

## Supported versions

Only the latest version on `main`, which is what's deployed, gets security fixes.

## Scope

In scope:

- the API in `src/`;
- the web client in `client/`;
- the deployment configuration in this repository.

Out of scope:

- issues in Neon, Render, Vercel, Upstash or Better Auth themselves (report those to them);
- denial of service by sheer volume;
- reports from automated scanners with no working proof.

## How FocusForest protects data

**Auth**
- Sign-in runs in the API on Better Auth: passwords are hashed with scrypt and never stored or logged, sessions are rows in Postgres behind an httpOnly, SameSite=Lax cookie, and logging out or deleting the account ends them at once.
- Session tokens live in `httpOnly`, `secure`, `sameSite` cookies.

**Input and requests**
- Every request body is validated with Zod.
- Auth routes are rate-limited.
- Helmet sets the security headers.
- CORS only allows the listed origins.
- Developer routes need a secret token and are off in production.

**Privacy**
- New accounts are private by default and need the user to be 13 or over.
- Users can download all their data or delete their account from the Me page.
- Crash reports are anonymous: no account, no IP address and no query strings.

**Repository**
- Secrets live only in the host's environment settings, never in git.
- `.env` files are ignored.
- CI scans the whole history with Gitleaks on every push.
- GitHub secret scanning with push protection is on.
- Dependabot watches for vulnerable dependencies.
