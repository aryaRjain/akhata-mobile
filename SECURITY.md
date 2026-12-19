# Security Policy

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Use GitHub's private vulnerability reporting feature (**Security → Advisories → Report a vulnerability**) on this repository:

- [github.com/aryaRjain/akhata-mobile/security](https://github.com/aryaRjain/akhata-mobile/security)

If private vulnerability reporting is unavailable for your account, open a minimal issue asking the maintainer ([@aryaRjain](https://github.com/aryaRjain)) for a private contact channel without including exploit details, credentials, or sensitive data.

## What to Include

- A clear description of the vulnerability and its potential impact.
- Minimal reproduction steps using fictional/disposable data only.
- Affected files, routes, or platform (`Android`, `iOS`, `Web`).

## Scope & Data Hygiene Notes

- Akhata Mobile is a client application; authentication, password hashing, session revocation, AMC licensing, and multi-device authorization are enforced by the companion backend server (maintained outside this repository).
- Never include real customer records, passwords, session tokens, or renewal keys in bug reports or pull requests.
- On Web, session tokens are expected to live in server-issued `HttpOnly` cookies; on Android and iOS, session tokens are stored in `expo-secure-store`. Passwords are never persisted on the client.
