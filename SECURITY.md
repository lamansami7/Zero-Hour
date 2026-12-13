# Security Policy

## Reporting a vulnerability

Please report security issues privately to the repository owner
([@lamansami7](https://github.com/lamansami7/Zero-Hour)) via a GitHub
private vulnerability report or direct message. Do not open a public issue
for a suspected vulnerability.

Include, if possible:

- A description of the issue and its impact
- Steps to reproduce
- The affected version/commit and browser

We will acknowledge reports as soon as possible and coordinate a fix and
disclosure timeline with you.

## Scope and notes

- Zero-Hour is a static browser game. It stores settings, campaign
  checkpoints, and a survival best score in `localStorage` only — no account
  system, no network calls to game servers, and no analytics.
- All audio and visuals are generated locally at runtime; the only external
  request is the Google Fonts stylesheet, which falls back to system fonts
  when offline.
- Dependencies are limited to `three` (runtime) and `vite` (build). Run
  `npm audit` to check for known vulnerabilities; CI does not currently run
  audit, so check it manually before releases.
- Never commit credentials, tokens, or private keys. If you find a secret in
  the repository history, report it privately so it can be rotated and
  purged.
