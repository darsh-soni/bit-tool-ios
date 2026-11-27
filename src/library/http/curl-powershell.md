---
title: Testing with curl and PowerShell
pack: HTTP
tags: [http, curl, powershell, invoke-webrequest, redirects, timing, tls, resolve]
---

`curl` ships with macOS, Linux and Windows 10/11 (`curl.exe`). In Windows PowerShell 5.1, plain `curl` is an alias for `Invoke-WebRequest`, so type `curl.exe`.

## curl one-liners

```sh
curl -I https://example.com
curl -sS -o /dev/null -w "%{http_code}\n" https://example.com
curl -IL http://example.com
curl -v https://example.com -o /dev/null
```

- `-I` sends a HEAD request and shows only headers. Some servers answer HEAD differently: use `-s -D - -o /dev/null` to see a GET's headers.
- `-L` follows redirects; with `-I` you see every hop and its `Location`.
- `-v` shows DNS result, IP, TLS version, certificate subject and issuer, and all headers.
- On Windows, use `-o NUL` instead of `-o /dev/null`.

## Test one server, bypassing DNS

Ask a specific IP for the site, with the right name for SNI and the Host header (before a DNS change, or to test one node behind a load balancer):

```sh
curl -I --resolve www.example.com:443:192.0.2.10 https://www.example.com
curl -I --connect-to www.example.com:443:203.0.113.5:8443 https://www.example.com
```

Don't use `-k` (ignore certificate errors) except to confirm a certificate problem; never in scripts.

## Timing

```sh
curl -sS -o /dev/null -w "dns %{time_namelookup}  connect %{time_connect}  tls %{time_appconnect}  first byte %{time_starttransfer}  total %{time_total}  code %{http_code}\n" https://example.com
```

Times are cumulative seconds from the start. Slow `dns` = resolver; slow `connect` = network path; slow `tls` = TLS handshake or certificate checks; slow first byte after TLS = the server or app.

## Other useful flags

```sh
curl -sS https://example.com -H "Accept: application/json"
curl -sS -X POST https://api.example.com/v1/items -H "Content-Type: application/json" -d '{"name":"test"}'
curl -sS --http1.1 -I https://example.com
curl -sS -4 -I https://example.com
curl -sS --max-time 10 -I https://example.com
```

`--http1.1` rules out HTTP/2 problems; `-4` / `-6` force IPv4 or IPv6; `--max-time` stops hanging tests.

## PowerShell (Invoke-WebRequest)

```powershell
$r = Invoke-WebRequest https://example.com -Method Head -UseBasicParsing
$r.StatusCode
$r.Headers
```

`-UseBasicParsing` is needed in Windows PowerShell 5.1 on machines where Internet Explorer was never run; PowerShell 7 ignores it.

Windows PowerShell 5.1 throws an error on 4xx/5xx. Read the code from the error:

```powershell
try { Invoke-WebRequest https://example.com/missing -UseBasicParsing }
catch { $_.Exception.Response.StatusCode.value__ }
```

PowerShell 7 can return the response instead, and stop at the first redirect <!-- verify -->:

```powershell
Invoke-WebRequest https://example.com/missing -SkipHttpErrorCheck
Invoke-WebRequest http://example.com -MaximumRedirection 0 -SkipHttpErrorCheck
```

Time a request, and check that a port is open first:

```powershell
Measure-Command { Invoke-WebRequest https://example.com -UseBasicParsing } | Select-Object TotalMilliseconds
Test-NetConnection example.com -Port 443
```

If Windows PowerShell 5.1 fails with "Could not create SSL/TLS secure channel" on an old Windows build, enable TLS 1.2 for the session:

```powershell
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
```
