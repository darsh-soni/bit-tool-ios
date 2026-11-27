---
title: Admin center URLs
pack: Microsoft 365 and Entra
tags: [microsoft 365, entra, intune, exchange, defender, purview, teams, sharepoint, azure, portal]
---

## Admin centers

| Admin center                  | URL                                       |
| ----------------------------- | ----------------------------------------- |
| Microsoft 365 admin center    | https://admin.microsoft.com               |
| Microsoft Entra admin center  | https://entra.microsoft.com               |
| Microsoft Intune admin center | https://intune.microsoft.com              |
| Exchange admin center         | https://admin.exchange.microsoft.com      |
| Microsoft Defender portal     | https://security.microsoft.com            |
| Microsoft Purview portal      | https://purview.microsoft.com             |
| Teams admin center            | https://admin.teams.microsoft.com         |
| SharePoint admin center       | https://TENANT-admin.sharepoint.com       |
| Power Platform admin center   | https://admin.powerplatform.microsoft.com |
| Azure portal                  | https://portal.azure.com                  |

For SharePoint, replace TENANT with the tenant's `.onmicrosoft.com` prefix.

## Where things are

- **Service health and message center:** Microsoft 365 admin center, Health.
- **Message trace:** Exchange admin center, Mail flow, Message trace.
- **Quarantine:** Defender portal, Email & collaboration, Review, Quarantine.
- **Sign-in logs:** Entra admin center, Monitoring & health, Sign-in logs.
- **Conditional Access:** Entra admin center, Protection, Conditional Access.
- **Device compliance:** Intune admin center, Devices.

Portal menus move often; the admin center search box is the quickest route.

## End-user pages

| Page                                    | URL                                           |
| --------------------------------------- | --------------------------------------------- |
| Microsoft 365 apps home                 | https://www.office.com                        |
| Outlook on the web                      | https://outlook.office.com                    |
| My Account (profile, devices, password) | https://myaccount.microsoft.com               |
| Security info (MFA methods)             | https://mysignins.microsoft.com/security-info |
| My Apps                                 | https://myapps.microsoft.com                  |

## Find a tenant ID from a domain

Open this in a browser (no sign-in needed). The tenant GUID is in the `issuer` value:

```text
https://login.microsoftonline.com/example.com/v2.0/.well-known/openid-configuration
```
