# Contributing to Akhata Mobile

Thank you for your interest in contributing to Akhata Mobile.

## Getting Started

1. Fork the repository and clone your fork locally.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npx expo start
   ```

## Development Guidelines

- **Keep domain logic pure:** Place accounting math, validation, inventory rules, PDF generation, and storage helpers under `src/features/ledger/` without React Native UI dependencies so they remain testable directly in Node.js.
- **Preserve integer paise & calendar-day precision:** Monetary values must use integer paise (`100` paise = `₹ 1.00`). Dates must remain timezone-free `YYYY-MM-DD` strings.
- **Keep scope focused:** Submit small, reviewable pull requests addressing a single bug or feature.
- **Match existing style:** Follow TypeScript strict mode (`tsconfig.json`) and ESLint rules (`eslint-config-expo`).
- **Protect secrets and real data:** Never commit `.env` files, passwords, session tokens, API keys, keystores, compiled APK/AAB binaries, or real business records.

## Running Checks Before Opening a Pull Request

Standalone checks run without any external backend:

```bash
npm run typecheck
npm run lint
npm run test:standalone
```

If you also have the companion Akhata backend checked out in the sibling `../server` directory, run the backend integration tests as well:

```bash
npm run test:integration
```

Do not skip or silence failing tests. If a change alters documented accounting assumptions or screen behavior, update `PROGRESS.md` and `README.md` in the same pull request.

## Reporting Bugs & Suggesting Features

Open an issue on [GitHub Issues](https://github.com/aryaRjain/akhata-mobile/issues) with:
- Steps to reproduce (using fictional/synthetic data only)
- Expected vs. actual behavior
- Platform and runtime (Android / iOS / Web, Node version)

For security vulnerabilities, see [SECURITY.md](SECURITY.md) instead of opening a public issue.
