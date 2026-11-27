---
title: HTTP status codes
pack: HTTP
tags: [http, status codes, 301, 302, 401, 403, 404, 429, 500, 502, 503, 504, redirect]
---

The first digit is the class (RFC 9110). For troubleshooting, the key question is **who sent the code**: the web server, a reverse proxy or load balancer, a CDN or a firewall in between. The `Server` and `Via` headers and the look of the error page usually tell you.

| Class | Meaning                                                |
| ----- | ------------------------------------------------------ |
| 1xx   | Informational (rarely seen)                            |
| 2xx   | Success                                                |
| 3xx   | Redirection: look at the `Location` header             |
| 4xx   | Client error: the request is wrong, or not allowed     |
| 5xx   | Server error: the server or something behind it failed |

## 2xx and 3xx

| Code | Name               | Notes                                                                        |
| ---- | ------------------ | ---------------------------------------------------------------------------- |
| 200  | OK                 |                                                                              |
| 201  | Created            | A POST or PUT created something; `Location` points to it                     |
| 204  | No Content         | Success with an empty body (common for APIs and CORS preflights)             |
| 301  | Moved Permanently  | Browsers cache it hard; a wrong 301 can stick until the cache is cleared     |
| 302  | Found              | Temporary redirect; browsers may change POST to GET                          |
| 304  | Not Modified       | Cached copy is still valid (answer to `If-None-Match` / `If-Modified-Since`) |
| 307  | Temporary Redirect | Like 302, but keeps the method and body                                      |
| 308  | Permanent Redirect | Like 301, but keeps the method and body                                      |

Redirect loops ("too many redirects") are usually HTTP to HTTPS rules fighting each other: e.g. a proxy that talks HTTP to the server, and a server that redirects every HTTP request to HTTPS.

## 4xx

| Code | Name                | Notes                                                                                 |
| ---- | ------------------- | ------------------------------------------------------------------------------------- |
| 400  | Bad Request         | Malformed request; also oversized cookies or headers on some servers                  |
| 401  | Unauthorized        | Not signed in, or credentials wrong. `WWW-Authenticate` says which scheme             |
| 403  | Forbidden           | Signed in (or not needed) but not allowed: permissions, IP restriction, WAF rule      |
| 404  | Not Found           | Wrong path, or the server hides a forbidden resource as 404                           |
| 405  | Method Not Allowed  | e.g. POST to a page that only accepts GET; `Allow` lists the methods                  |
| 408  | Request Timeout     | Client too slow to send the request                                                   |
| 409  | Conflict            | Conflicts with the current state (edit conflict, already exists)                      |
| 413  | Content Too Large   | Upload over the size limit of the server or proxy (e.g. nginx `client_max_body_size`) |
| 418  | I'm a teapot        | An April Fools' joke (RFC 2324); some sites use it to reject bots                     |
| 421  | Misdirected Request | Connection reused for a host the server doesn't serve; often certificate or SNI setup |
| 429  | Too Many Requests   | Rate limited; wait for `Retry-After`                                                  |

## 5xx

| Code | Name                  | Notes                                                                                                            |
| ---- | --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 500  | Internal Server Error | App crashed or misconfigured: check the app or web server error log                                              |
| 501  | Not Implemented       | Server doesn't support the method                                                                                |
| 502  | Bad Gateway           | Proxy or load balancer got a bad answer (or none) from the server behind it: backend down, crashed or wrong port |
| 503  | Service Unavailable   | Overloaded, in maintenance, or no healthy backends; may include `Retry-After`                                    |
| 504  | Gateway Timeout       | Proxy waited too long for the backend: slow app, database or firewall between them                               |

Vendors add their own codes, for example nginx 499 (client closed the connection) and Cloudflare 520–526 (problems between Cloudflare and the origin server, such as 521 origin down, 522 connection timed out, 525/526 TLS errors).

## Quick reading

- **Only one user or one browser fails:** cache, cookies or extensions. Try a private window.
- **Fails outside the network but not inside (or the reverse):** DNS answers differ, or a firewall/WAF rule; compare with `curl --resolve` (see the curl page).
- **401 in a loop on an intranet site:** Windows authentication (Kerberos/NTLM) not working: site not in the Local intranet zone, or SPN problems.
