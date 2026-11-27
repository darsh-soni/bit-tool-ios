---
title: Exchange Online NDR codes
pack: Email codes
tags: [exchange online, microsoft 365, ndr, bounce, 5.1.10, 5.7.708, 5.7.520, dmarc, spf, dbeb]
---

Bounces that Microsoft 365 users see most often, with the usual fix. "Generating server" in the NDR tells you which side rejected it: a Microsoft server means Exchange Online, anything else means the other organisation's mail system. Confirm with a message trace (Exchange admin center, Mail flow, Message trace).

## Recipient problems

| Code                                                | Meaning                                                              | Usual fix                                                                                                               |
| --------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 550 5.1.1 RESOLVER.ADR.ExRecipNotFound              | Recipient not found                                                  | Check the address; clear the stale entry from Outlook autocomplete                                                      |
| 550 5.1.10 RESOLVER.ADR.RecipientNotFound           | Recipient not found by SMTP address lookup                           | Address is wrong or the mailbox was removed; if internal, check the proxy addresses                                     |
| 550 5.4.1 Recipient address rejected: Access denied | Directory-Based Edge Blocking: address not in the tenant's directory | Sender: check the address. Admin: create the recipient, or set the domain to Internal relay if mailboxes live elsewhere |
| 554 5.2.2 mailbox full                              | Recipient's mailbox is over quota                                    | Recipient frees space or archives; admin can raise the quota or enable archiving                                        |
| 550 5.2.121 / 5.2.122                               | Recipient's per-hour receiving limit reached                         | Wait an hour and resend; look for a mail loop or bulk sender                                                            |
| 554 5.4.6 / 5.4.14 Hop count exceeded               | Mail loop                                                            | Check forwarding, connectors and MX records that point back to each other                                               |
| 4.4.7 / 5.4.300 Message expired                     | Gave up after retrying (temporary failures)                          | Check the recipient domain's MX and that its server accepts mail from Microsoft                                         |

## Groups and restrictions

| Code                                                                      | Meaning                                               | Usual fix                                                                                                                |
| ------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 550 5.7.133 RESOLVER.RST.SenderNotAuthenticatedForGroup                   | Group only accepts mail from internal senders         | Allow external senders on the group (or the Microsoft 365 group's "Let people outside the organisation email the group") |
| 550 5.7.134 RESOLVER.RST.SenderNotAuthenticatedForMailbox <!-- verify --> | Mailbox only accepts authenticated (internal) senders | Turn off "Require that all senders are authenticated" on that recipient                                                  |
| 550 5.7.124 <!-- verify -->                                               | Sender isn't on the group's allowed senders list      | Add the sender to the group's delivery management list                                                                   |
| 550 5.7.1 Delivery not authorized                                         | Recipient restriction, mail flow rule or block        | Read the text; check delivery restrictions and transport rules                                                           |

## Sender and authentication

| Code                                                                          | Meaning                                                               | Usual fix                                                                                          |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 550 5.7.23 Sender Policy Framework violation                                  | Recipient's SPF check failed hard (`-all`)                            | Add the sending server or service to the sender domain's SPF record                                |
| 550 5.7.509 Access denied, sending domain does not pass DMARC verification    | Sender's domain has DMARC `p=reject` and the message failed it        | Fix SPF/DKIM alignment for the sending service; for forwarders, look at ARC                        |
| 550 5.7.520 Access denied, organization does not allow external forwarding    | Outbound spam policy blocks automatic forwarding to outside addresses | Allow automatic forwarding for those users in a custom outbound spam policy, or remove the forward |
| 530 5.7.57 Client was not authenticated to send anonymous mail                | Device or app sent without logging in                                 | Use SMTP AUTH on `smtp.office365.com` port 587 with STARTTLS, or a connector                       |
| 535 5.7.139 Authentication unsuccessful, SmtpClientAuthentication is disabled | SMTP AUTH is off for the tenant or mailbox                            | Enable authenticated SMTP for that mailbox only, or use a connector or modern auth                 |
| 550 5.7.64 TenantAttribution; Relay Access Denied                             | Inbound connector couldn't match the sending IP or certificate        | Check the connector's IPs or certificate name against the device or server sending                 |
| 550 5.7.512 Message must be RFC 5322 section 3.6.2 compliant                  | Message has no valid From header                                      | Fix the sending app so it sets a From address                                                      |

## Tenant or sender blocked by Microsoft

| Code                                                              | Meaning                                                                     | Usual fix                                                                                                                      |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 550 5.1.8 Access denied, bad outbound sender                      | User was blocked for sending spam (account likely compromised)              | Secure the account (reset password, revoke sessions, check rules), then release it in the Defender portal, Restricted entities |
| 550 5.7.501 / 5.7.502 / 5.7.503                                   | Spam abuse detected, sender blocked                                         | Same as above; check for compromise first                                                                                      |
| 550 5.7.606–649 Access denied, banned sending IP                  | Sending IP is on Microsoft's blocklist                                      | Request delisting at the delist portal (sender.office.com)                                                                     |
| 4.7.500–699 Access denied, please try again later                 | New or suspicious sending IP is being throttled                             | Temporary; the sender keeps retrying                                                                                           |
| 550 5.7.700–749 Access denied, tenant has exceeded threshold      | Tenant blocked for sending too much spam                                    | Contact Microsoft support after cleaning up compromised accounts                                                               |
| 550 5.7.708 Access denied, traffic not accepted from this IP      | Outbound mail from a low-reputation range, typical for new or trial tenants | Add paid licences, verify the domain and set up SPF/DKIM, then contact Microsoft support                                       |
| 550 5.7.750 Client blocked from sending from unregistered domains | Sending from a domain that isn't an accepted domain in the tenant           | Add and verify the domain in the tenant, or change the From address                                                            |
| 5.1.90 Daily recipient limit reached                              | Mailbox hit the daily recipient rate limit                                  | Wait 24 hours; use a bulk mail service for mass mailings                                                                       |

## Admin checks

```powershell
Get-MessageTraceV2 -RecipientAddress user@example.com -StartDate (Get-Date).AddDays(-2) -EndDate (Get-Date)
Get-Recipient user@example.com | Format-List RecipientType, EmailAddresses
Get-AcceptedDomain | Format-Table DomainName, DomainType
Get-DistributionGroup group@example.com | Format-List RequireSenderAuthenticationEnabled, AcceptMessagesOnlyFrom*
```

Run after `Connect-ExchangeOnline`. `DomainType` must be `InternalRelay` (not `Authoritative`) when some recipients for the domain live on another system.
