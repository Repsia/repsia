# Security policy

Repsia is designed to move production data, so security reports come first.

## Reporting a vulnerability

Report privately through
[GitHub private vulnerability reporting](https://github.com/Repsia/repsia/security/advisories/new).
Do not open a public issue, discussion or pull request with details. If the form is unavailable, open
an issue that only asks for a private channel.

Include the affected component and commit, the impact, and the smallest reproduction you can build
with synthetic data. Never attach real production data, secrets or personal information.

## What to expect

These are targets, not guarantees, while the project has a single maintainer:

- Acknowledgement within 3 business days.
- First assessment within 10 business days.
- Coordinated disclosure once a fix is available, by default within 90 days of the report.
- Credit in the advisory, unless you prefer to stay anonymous.

## Safe harbour

Good-faith research is welcome when it uses your own installations and synthetic data, avoids harm to
others, and gives us reasonable time to fix the issue before disclosure.

## Supported versions

Nothing has been released. Only the `main` branch receives fixes.

## Scope

The [threat model](docs/threat-model.md) describes the trust boundaries. Reports about scrubbing
bypasses, replay side effects, network escapes, pool authentication and prompt injection through
captured values are especially valuable.
