---
title: SMTP reply and status codes
pack: Email codes
tags: [smtp, ndr, bounce, 550, 5.1.1, 5.7.1, 4.4.7, enhanced status codes, rfc 3463]
---

A bounce (NDR) usually has two codes: the three-digit SMTP reply (`550`) and the enhanced status code (`5.1.1`). The first digit says who should act:

| First digit | Meaning                                                                             |
| ----------- | ----------------------------------------------------------------------------------- |
| 2           | Success                                                                             |
| 3           | Go on (server waits for more input, e.g. the message body)                          |
| 4           | Temporary failure: the sending server keeps retrying, then bounces when it gives up |
| 5           | Permanent failure: no retry, bounce straight away                                   |

The text after the codes is written by the server that rejected the message, and usually says more than the code. Note which server it was (often shown as "Remote server" in the NDR).

## SMTP reply codes

| Code | Meaning                                                                              |
| ---- | ------------------------------------------------------------------------------------ |
| 220  | Server ready (greeting)                                                              |
| 221  | Closing the connection                                                               |
| 235  | Authentication succeeded                                                             |
| 250  | OK, command accepted (after DATA: message queued)                                    |
| 251  | User not local, will forward                                                         |
| 334  | Authentication challenge (AUTH in progress)                                          |
| 354  | Start sending the message body, end with `.` on its own line                         |
| 421  | Service not available, closing connection (overloaded, throttling, shutting down)    |
| 450  | Mailbox unavailable, try later (often greylisting)                                   |
| 451  | Local error in processing, try later (often a temporary DNS or policy check failure) |
| 452  | Insufficient storage, or too many recipients in this session                         |
| 454  | TLS not available, or temporary authentication failure                               |
| 500  | Syntax error, command not recognised                                                 |
| 501  | Syntax error in parameters (e.g. malformed address)                                  |
| 502  | Command not implemented                                                              |
| 503  | Bad sequence of commands (e.g. RCPT before MAIL, or AUTH required first)             |
| 521  | Server does not accept mail (RFC 7504)                                               |
| 530  | Authentication required                                                              |
| 535  | Authentication credentials invalid                                                   |
| 550  | Rejected: mailbox unavailable, or refused by policy (spam, relay, authentication)    |
| 551  | User not local                                                                       |
| 552  | Exceeded storage allocation (mailbox full) or message too big                        |
| 553  | Mailbox name not allowed (bad address syntax, or sender not allowed)                 |
| 554  | Transaction failed; also "no SMTP service here" in a greeting                        |
| 556  | Domain does not accept mail (RFC 7504, null MX)                                      |

## Enhanced status codes (RFC 3463)

Format `class.subject.detail`. Class: `2` success, `4` temporary, `5` permanent.

| Subject | Area                                         |
| ------- | -------------------------------------------- |
| x.0.x   | Other or undefined                           |
| x.1.x   | Addressing (sender or recipient address)     |
| x.2.x   | Mailbox (full, disabled)                     |
| x.3.x   | Mail system (receiving system, message size) |
| x.4.x   | Network and routing (DNS, connection, loops) |
| x.5.x   | SMTP protocol                                |
| x.6.x   | Message content or media                     |
| x.7.x   | Security or policy                           |

## Common enhanced codes

| Code   | Meaning                                     | Usual fix                                                                         |
| ------ | ------------------------------------------- | --------------------------------------------------------------------------------- |
| 5.1.1  | Bad destination mailbox address             | Recipient address doesn't exist: check spelling, clear Outlook autocomplete entry |
| 5.1.2  | Bad destination system address              | Domain doesn't exist or has no MX: check the domain                               |
| 5.1.3  | Bad destination address syntax              | Fix the address format                                                            |
| 5.2.1  | Mailbox disabled, not accepting messages    | Recipient's mailbox is disabled or blocked                                        |
| 5.2.2  | Mailbox full                                | Recipient must free space (or sender's own mailbox, if it says so)                |
| 5.2.3  | Message length exceeds administrative limit | Send a smaller message or a link instead of attachments                           |
| 5.3.4  | Message too big for system                  | Same as above; check both sender and recipient size limits                        |
| 4.4.1  | No answer from host                         | Receiving server down or port 25 blocked; sender keeps retrying                   |
| 4.4.2  | Bad connection                              | Connection dropped; usually clears on retry                                       |
| 4.4.7  | Delivery time expired                       | Gave up after retrying: check the recipient's MX and that it accepts mail         |
| 5.4.4  | Unable to route                             | No MX or A record for the domain: check DNS                                       |
| 5.4.6  | Routing loop detected                       | Forwarding or connector loop: check forwarding rules and connectors               |
| 5.7.0  | Other security or policy failure            | Read the server's text                                                            |
| 5.7.1  | Delivery not authorised, message refused    | Recipient policy: sender blocked, relay denied, group restriction                 |
| 5.7.8  | Authentication credentials invalid          | Wrong username/password, or modern auth required (RFC 4954)                       |
| 5.7.23 | SPF validation failed                       | Add the sending server or service to the sender domain's SPF record (RFC 7372)    |
| 5.7.25 | Reverse DNS validation failed               | Sending IP needs a PTR record that matches its hostname (RFC 7372)                |
| 5.7.26 | Multiple authentication checks failed       | SPF and DKIM both failed, often DMARC: fix SPF and DKIM alignment (RFC 7372)      |

Providers also invent their own codes (Microsoft uses 5.4.1 for Directory-Based Edge Blocking, while RFC 3463 says x.4.1 is "no answer from host"). Always read the text, not only the code. See the Exchange Online NDR page for Microsoft 365.

## Test a server by hand

```sh
nc -v mail.example.com 25
openssl s_client -starttls smtp -connect mail.example.com:25 -crlf
```

```powershell
Test-NetConnection mail.example.com -Port 25
```

Many home and mobile ISPs block outbound port 25, so test from a network that allows it.
