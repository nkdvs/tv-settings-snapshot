# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 1.0.x | Yes |

## Reporting a vulnerability

Please report security issues **privately** through GitHub Security Advisories:

https://github.com/nkdvs/tv-settings-snapshot/security/advisories

Do not open a public issue for a vulnerability before a fix is available. Include a clear
description, reproduction steps, the affected version, and any relevant browser or TradingView
context. You will receive a response as soon as practical.

## Scope notes

The extension is local-only: it makes no network requests and bundles no remote code. Relevant
security areas include the content script's closed Shadow DOM mount on TradingView pages, CSV/JSON
parsing and HTML escaping in the side panel, and the storage migration from legacy keys.
