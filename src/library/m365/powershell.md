---
title: PowerShell one-liners
pack: Microsoft 365 and Entra
tags: [powershell, exchange online, microsoft graph, entra, mailbox, licence, mfa, msonline]
---

The **MSOnline** and **AzureAD** modules are retired. Use **Microsoft Graph PowerShell** (`Microsoft.Graph`) for users, groups, licences and devices, and **ExchangeOnlineManagement** for mail. Replace `user@example.com` and friends with real addresses.

## Install and connect

```powershell
Install-Module ExchangeOnlineManagement -Scope CurrentUser
Install-Module Microsoft.Graph -Scope CurrentUser
```

```powershell
Connect-ExchangeOnline -UserPrincipalName admin@example.com
```

```powershell
Connect-MgGraph -Scopes "User.ReadWrite.All", "Group.ReadWrite.All", "Directory.Read.All"
Get-MgContext
```

```powershell
Disconnect-ExchangeOnline -Confirm:$false
Disconnect-MgGraph
```

Which Graph permission does a cmdlet need?

```powershell
Find-MgGraphCommand -Command Get-MgUser | Select-Object -First 1 -ExpandProperty Permissions
```

## Exchange Online: mailboxes

Mailbox size and item count:

```powershell
Get-EXOMailboxStatistics user@example.com | Select-Object DisplayName, TotalItemSize, ItemCount
```

Convert a user mailbox to shared:

```powershell
Set-Mailbox user@example.com -Type Shared
```

Give full access (with Outlook auto-mapping):

```powershell
Add-MailboxPermission -Identity shared@example.com -User user@example.com -AccessRights FullAccess -AutoMapping $true
```

Give Send As:

```powershell
Add-RecipientPermission -Identity shared@example.com -Trustee user@example.com -AccessRights SendAs -Confirm:$false
```

Give Send on Behalf:

```powershell
Set-Mailbox shared@example.com -GrantSendOnBehalfTo @{ Add = "user@example.com" }
```

Who has access to a mailbox:

```powershell
Get-MailboxPermission shared@example.com | Where-Object { $_.User -notlike "NT AUTHORITY*" }
```

Calendar permissions:

```powershell
Get-MailboxFolderPermission -Identity user@example.com:\Calendar
Add-MailboxFolderPermission -Identity user@example.com:\Calendar -User other@example.com -AccessRights Editor
Set-MailboxFolderPermission -Identity user@example.com:\Calendar -User Default -AccessRights LimitedDetails
```

Out of office:

```powershell
Set-MailboxAutoReplyConfiguration -Identity user@example.com -AutoReplyState Enabled -InternalMessage "I'm away until Monday." -ExternalMessage "I'm away until Monday."
```

Enable the online archive and litigation hold:

```powershell
Enable-Mailbox user@example.com -Archive
Set-Mailbox user@example.com -LitigationHoldEnabled $true
```

## Exchange Online: forwarding and rules

Forward a mailbox (keep a copy):

```powershell
Set-Mailbox user@example.com -ForwardingSmtpAddress "smtp:other@example.com" -DeliverToMailboxAndForward $true
```

Remove forwarding:

```powershell
Set-Mailbox user@example.com -ForwardingSmtpAddress $null -ForwardingAddress $null
```

Find every mailbox that forwards (common after a compromise):

```powershell
Get-EXOMailbox -ResultSize Unlimited -Properties ForwardingSmtpAddress, ForwardingAddress | Where-Object { $_.ForwardingSmtpAddress -or $_.ForwardingAddress } | Select-Object UserPrincipalName, ForwardingSmtpAddress, ForwardingAddress
```

Inbox rules for one user:

```powershell
Get-InboxRule -Mailbox user@example.com | Select-Object Name, Enabled, ForwardTo, RedirectTo, MoveToFolder, DeleteMessage
```

## Exchange Online: mail flow

Message trace for the last two days:

```powershell
Get-MessageTraceV2 -SenderAddress sender@example.net -StartDate (Get-Date).AddDays(-2) -EndDate (Get-Date)
```

`Get-MessageTraceV2` replaces `Get-MessageTrace` and `Get-MessageTraceDetail` (deprecation began 1 September 2025 for worldwide tenants).

Quarantined messages for a recipient, then release one:

```powershell
Get-QuarantineMessage -RecipientAddress user@example.com
Release-QuarantineMessage -Identity "<Identity from the list>" -ReleaseToAll
```

Block a sender tenant-wide:

```powershell
New-TenantAllowBlockListItems -ListType Sender -Block -Entries "spammer@example.net" -NoExpiration
```

DKIM status:

```powershell
Get-DkimSigningConfig | Select-Object Domain, Enabled, Status
```

Is the unified audit log on?

```powershell
Get-AdminAuditLogConfig | Select-Object UnifiedAuditLogIngestionEnabled
```

## Exchange Online: groups

```powershell
Get-DistributionGroupMember -Identity group@example.com
Add-DistributionGroupMember -Identity group@example.com -Member user@example.com
Add-UnifiedGroupLinks -Identity team@example.com -LinkType Members -Links user@example.com
```

## Microsoft Graph: users

Account details:

```powershell
Get-MgUser -UserId user@example.com -Property DisplayName, AccountEnabled, LastPasswordChangeDateTime, UsageLocation | Select-Object DisplayName, AccountEnabled, LastPasswordChangeDateTime, UsageLocation
```

All disabled accounts:

```powershell
Get-MgUser -All -Filter "accountEnabled eq false" | Select-Object DisplayName, UserPrincipalName
```

Block sign-in and end every session (offboarding or compromise):

```powershell
Update-MgUser -UserId user@example.com -AccountEnabled:$false
Revoke-MgUserSignInSession -UserId user@example.com
```

Registered MFA methods:

```powershell
Get-MgUserAuthenticationMethod -UserId user@example.com
```

Recent sign-ins (needs `AuditLog.Read.All` and Entra ID P1 or higher):

```powershell
Get-MgAuditLogSignIn -Filter "userPrincipalName eq 'user@example.com'" -Top 20 | Select-Object CreatedDateTime, AppDisplayName, IpAddress, Status
```

## Microsoft Graph: licences

Licences in the tenant (used / bought):

```powershell
Get-MgSubscribedSku | Select-Object SkuPartNumber, ConsumedUnits, @{ n = 'Enabled'; e = { $_.PrepaidUnits.Enabled } }
```

A user's licences:

```powershell
Get-MgUserLicenseDetail -UserId user@example.com | Select-Object SkuPartNumber
```

Assign a licence (the user needs a usage location first):

```powershell
Update-MgUser -UserId user@example.com -UsageLocation CA
$sku = Get-MgSubscribedSku | Where-Object SkuPartNumber -eq 'O365_BUSINESS_PREMIUM'
Set-MgUserLicense -UserId user@example.com -AddLicenses @{ SkuId = $sku.SkuId } -RemoveLicenses @()
```

`O365_BUSINESS_PREMIUM` is the part number for Microsoft 365 Business Standard (`SPB` is Business Premium, `O365_BUSINESS_ESSENTIALS` is Business Basic).

## Microsoft Graph: groups and devices

```powershell
$g = Get-MgGroup -Filter "displayName eq 'Sales'"
Get-MgGroupMember -GroupId $g.Id -All
New-MgGroupMember -GroupId $g.Id -DirectoryObjectId (Get-MgUser -UserId user@example.com).Id
```

```powershell
Get-MgDevice -Filter "displayName eq 'PC-01'"
Get-MgDeviceManagementManagedDevice -Filter "userPrincipalName eq 'user@example.com'" | Select-Object DeviceName, OperatingSystem, ComplianceState, LastSyncDateTime
```

Intune devices need the `DeviceManagementManagedDevices.Read.All` scope.

## Password resets

Reset passwords in the admin center rather than in a script, so the temporary password never lands in your PowerShell history.
