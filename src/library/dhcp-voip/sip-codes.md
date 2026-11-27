---
title: SIP response codes
pack: DHCP and VoIP
tags: [sip, voip, response codes, 401, 403, 404, 408, 480, 486, 487, 488, 503, 603]
---

SIP responses (RFC 3261) work like HTTP: the first digit is the class. Phone and PBX logs, and SIP traces from the provider, show these codes in the call flow.

| Class | Meaning                                                   |
| ----- | --------------------------------------------------------- |
| 1xx   | Provisional: still working on it (trying, ringing)        |
| 2xx   | Success                                                   |
| 3xx   | Redirection: try another address                          |
| 4xx   | Client error: problem with this request or this recipient |
| 5xx   | Server error: the server or a gateway failed              |
| 6xx   | Global failure: the call won't succeed anywhere           |

## Common codes

| Code      | Name                            | What it usually means                                                                                                                   |
| --------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 100       | Trying                          | Next hop got the request                                                                                                                |
| 180       | Ringing                         | Far end is ringing; the caller's phone plays ringback locally                                                                           |
| 183       | Session Progress                | Early media: the network plays ringback or announcements. No ringback heard often means early media is blocked                          |
| 200       | OK                              | Request succeeded (call answered, registration accepted)                                                                                |
| 202       | Accepted                        | Accepted for later processing (e.g. a REFER for a transfer)                                                                             |
| 301 / 302 | Moved permanently / temporarily | Call forwarded to another contact                                                                                                       |
| 400       | Bad Request                     | Malformed message; often a SIP ALG on a firewall rewriting packets                                                                      |
| 401       | Unauthorized                    | Registrar or server asks for credentials. Normal once; repeated means wrong username or password                                        |
| 403       | Forbidden                       | Understood but refused: wrong credentials, account suspended, IP not allowed, or no permission to call that number (e.g. international) |
| 404       | Not Found                       | Number or user doesn't exist on that server; check the dialled format (+1, prefixes)                                                    |
| 405       | Method Not Allowed              | Server doesn't allow that request type                                                                                                  |
| 407       | Proxy Authentication Required   | Like 401, but from a proxy. Normal once per call                                                                                        |
| 408       | Request Timeout                 | No answer in time: device offline, firewall dropping SIP, NAT timeout                                                                   |
| 480       | Temporarily Unavailable         | Recipient is reachable in principle but not now: not registered, Do Not Disturb                                                         |
| 481       | Call/Transaction Does Not Exist | Request for a call the server doesn't know; often after a NAT or failover problem                                                       |
| 484       | Address Incomplete              | Number too short; check the dial plan                                                                                                   |
| 486       | Busy Here                       | Recipient's phone is busy                                                                                                               |
| 487       | Request Terminated              | Call cancelled before answer (caller hung up, or another phone in a ring group answered)                                                |
| 488       | Not Acceptable Here             | Media negotiation failed: no codec in common, or SRTP vs RTP mismatch                                                                   |
| 491       | Request Pending                 | Both sides sent a re-INVITE at once; retried automatically                                                                              |
| 500       | Server Internal Error           | PBX or provider failed processing the request                                                                                           |
| 502       | Bad Gateway                     | Downstream server or gateway sent an invalid response                                                                                   |
| 503       | Service Unavailable             | Server overloaded, trunk down, no channels left, or in maintenance                                                                      |
| 504       | Server Time-out                 | A downstream server didn't answer in time                                                                                               |
| 600       | Busy Everywhere                 | Recipient busy on every device                                                                                                          |
| 603       | Decline                         | Recipient rejected the call (Decline button, call screening, spam blocking)                                                             |
| 604       | Does Not Exist Anywhere         | Number or user doesn't exist                                                                                                            |
| 606       | Not Acceptable                  | Recipient can't accept this kind of session (media)                                                                                     |

## Quick troubleshooting

- **Phone won't register:** repeated 401/403 = credentials or account; 408 or no response = network, firewall or wrong server/port.
- **Outbound calls fail with 403 or 404:** check number format and the trunk's calling permissions with the provider.
- **No audio but the call connects (200 OK):** signalling works, media doesn't: RTP blocked, NAT, or SIP ALG. See the VoIP page.
- **488 on transfer or hold:** codec or SRTP settings differ between the phones, PBX and trunk.
