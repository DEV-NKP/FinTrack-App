# Contributing to FinTrack

Thank you for your interest in contributing to FinTrack!

FinTrack welcomes meaningful contributions that improve application functionality, reliability, accessibility, security, and overall user experience.

Please read this document before submitting changes.

## Code of Conduct

All contributors are expected to communicate respectfully and professionally.

Be constructive, respect different perspectives, and help maintain a welcoming development environment.

## Before You Start

- Check existing issues and pull requests before starting work.
- For significant changes, open an issue first to discuss the proposed implementation.
- Avoid duplicating existing functionality.
- Do not introduce unnecessary dependencies.
- Never include credentials, private keys, or sensitive user information in commits.

## Development Setup

1. Fork the repository.
2. Clone your fork.
3. Install dependencies using `npm install`.
4. Configure your local environment using `.env.example`.
5. Start the development server using `npx expo start`.

## Branch Naming

Use descriptive branch names:

| Type | Example |
|---|---|
| Feature | `feature/transaction-management` |
| Bug fix | `fix/authentication-error` |
| Documentation | `docs/update-readme` |
| Refactoring | `refactor/finance-services` |
| Security | `security/credential-handling` |

Do not commit directly to `main`.

## Commit Messages

Use clear and descriptive commit messages.

Recommended format:

```text
type: short description
```

Examples:

```text
feat: add transaction filtering
fix: resolve Google authentication issue
docs: update installation instructions
refactor: simplify financial calculations
test: add transaction validation tests
security: improve credential handling
```

## Pull Request Process

1. Create a dedicated branch.
2. Make focused changes.
3. Follow the existing code style and architecture.
4. Run the relevant checks.
5. Update documentation when necessary.
6. Commit and push your changes.
7. Open a pull request against `main`.

### Required Checks

Run the checks supported by the current project:

- [ ] `npm test` (if configured)
- [ ] `npm run typecheck` (if configured)
- [ ] `npx expo-doctor`
- [ ] `npx expo export --platform android` (where applicable)
- [ ] Verify the affected functionality manually.
- [ ] Confirm no secrets or sensitive files are included.

Do not claim that a check passed unless it was actually executed successfully.

## Code Quality Guidelines

- Prefer readable, maintainable code.
- Use TypeScript types appropriately.
- Reuse existing components and utilities.
- Avoid unnecessary code duplication.
- Handle errors gracefully.
- Keep application performance in mind.
- Follow established Expo and React Native conventions.
- Consider offline behavior when modifying data-related functionality.
- Avoid introducing breaking changes without discussion.

## Security Requirements

- Never commit `.env` files.
- Never expose API keys, OAuth secrets, or signing credentials.
- Never include production database credentials.
- Do not submit real financial records or personal information in test fixtures.
- Report security vulnerabilities privately using the process in `SECURITY.md`.

## Licensing

By submitting a contribution, you agree that your contribution will be distributed under the project's GNU Affero General Public License v3.0 (AGPL-3.0).

You must have the legal right to submit the code and any associated assets.

Do not submit code, assets, or dependencies that violate third-party licenses.

## Questions

For questions about contributing, open a GitHub issue for general development discussions.

For security concerns, follow `SECURITY.md` instead of creating a public issue.

Thank you for helping improve FinTrack!
