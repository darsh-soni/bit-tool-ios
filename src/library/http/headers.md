---
title: Useful HTTP headers
pack: HTTP
tags: [http, headers, cache-control, cors, hsts, location, retry-after, x-forwarded-for]
---

Header names are case-insensitive. See them with `curl -I` or in the browser's developer tools (Network tab).

## Response headers

| Header                      | Example                                | What it tells you                                                                                      |
| --------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `Content-Type`              | `text/html; charset=utf-8`             | What the body is. A wrong type makes browsers refuse scripts or download files instead of showing them |
| `Content-Length`            | `5120`                                 | Body size in bytes                                                                                     |
| `Location`                  | `https://www.example.com/`             | Where a 3xx redirect (or a 201) points                                                                 |
| `Cache-Control`             | `max-age=3600`, `no-store`, `no-cache` | Caching rules. `no-cache` means "check with the server first", `no-store` means "never keep"           |
| `ETag` / `Last-Modified`    | `"abc123"`                             | Version of the content, used for 304 Not Modified                                                      |
| `Age`                       | `120`                                  | Seconds the answer has been in a shared cache (CDN); shows you got a cached copy                       |
| `Retry-After`               | `120` or a date                        | With 429 or 503: when to try again                                                                     |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains`  | HSTS: browser will only use HTTPS for this site for that many seconds                                  |
| `Set-Cookie`                | `id=…; Secure; HttpOnly; SameSite=Lax` | Cookie flags; missing `Secure` on HTTPS sites is a finding in security scans                           |
| `Server` / `Via`            | `nginx`, `1.1 proxy`                   | What answered, and proxies in the path                                                                 |
| `WWW-Authenticate`          | `Negotiate`, `NTLM`, `Bearer`, `Basic` | With 401: which sign-in method the server wants                                                        |

HSTS can't be undone from the server side quickly: browsers remember it for `max-age`. A site with a broken certificate and HSTS gives no "proceed anyway" option.

## Request headers

| Header              | Example                     | What it's for                                                                                                                                |
| ------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `Host`              | `www.example.com`           | Which site on a shared server; wrong Host means the default site                                                                             |
| `User-Agent`        | `curl/8.x`                  | Client software; some WAFs block unusual agents                                                                                              |
| `Authorization`     | `Bearer eyJ…`               | Credentials. Treat as a secret, never paste into tickets                                                                                     |
| `Accept`            | `application/json`          | Formats the client wants                                                                                                                     |
| `Cookie`            | `id=…`                      | Session cookies (also secret)                                                                                                                |
| `If-None-Match`     | `"abc123"`                  | "Send it only if changed" (gets 304 otherwise)                                                                                               |
| `X-Forwarded-For`   | `203.0.113.7, 198.51.100.2` | Original client IP added by proxies: first entry is the client, later ones are proxies. Easy to fake, so trust it only from your own proxies |
| `X-Forwarded-Proto` | `https`                     | Original scheme; servers behind a TLS-terminating proxy need it to avoid redirect loops                                                      |

## CORS

Browsers block a web page from reading responses from **another origin** (scheme + host + port) unless that server allows it. Non-simple requests (e.g. JSON POST, custom headers) send an `OPTIONS` preflight first.

| Header                             | Meaning                                                    |
| ---------------------------------- | ---------------------------------------------------------- |
| `Origin` (request)                 | The page's origin, e.g. `https://app.example.com`          |
| `Access-Control-Allow-Origin`      | Origins allowed to read the response: one origin or `*`    |
| `Access-Control-Allow-Methods`     | Methods allowed (preflight answer)                         |
| `Access-Control-Allow-Headers`     | Request headers allowed (preflight answer)                 |
| `Access-Control-Allow-Credentials` | `true` to allow cookies; can't be combined with origin `*` |
| `Access-Control-Max-Age`           | Seconds the browser may cache the preflight answer         |

CORS errors appear only in the browser console; `curl` isn't affected, so a URL can work in curl and fail in a web app. Check the server's answer with:

```sh
curl -i -X OPTIONS https://api.example.com/v1/items \
  -H "Origin: https://app.example.com" \
  -H "Access-Control-Request-Method: POST"
```
