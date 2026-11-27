---
title: Active Directory and Windows ports
pack: Ports and protocols
tags: [ports, active directory, kerberos, ldap, ldaps, smb, rpc, domain controller, firewall]
---

What a domain member needs to reach a domain controller, plus other common Windows services.

## Domain controller

| Port        | Proto    | Service                            | Notes                                                                    |
| ----------- | -------- | ---------------------------------- | ------------------------------------------------------------------------ |
| 53          | TCP, UDP | DNS                                | Clients must use the DCs (or AD-integrated DNS) for SRV lookups          |
| 88          | TCP, UDP | Kerberos                           | Authentication                                                           |
| 464         | TCP, UDP | Kerberos password change (kpasswd) |                                                                          |
| 389         | TCP, UDP | LDAP                               | UDP for the DC locator ("LDAP ping")                                     |
| 636         | TCP      | LDAPS                              | LDAP over TLS; needs a DC certificate                                    |
| 3268        | TCP      | Global Catalog                     |                                                                          |
| 3269        | TCP      | Global Catalog over TLS            |                                                                          |
| 445         | TCP      | SMB                                | SYSVOL and NETLOGON (Group Policy, logon scripts)                        |
| 135         | TCP      | RPC endpoint mapper                | Then a dynamic port, see below                                           |
| 49152–65535 | TCP      | RPC dynamic range                  | Default since Windows Server 2008 / Vista                                |
| 123         | UDP      | NTP (W32Time)                      | Domain time hierarchy; Kerberos needs clocks within 5 minutes by default |
| 9389        | TCP      | AD Web Services                    | Used by the ActiveDirectory PowerShell module and ADAC                   |

## File, print and management

| Port        | Proto    | Service                     | Notes                                             |
| ----------- | -------- | --------------------------- | ------------------------------------------------- |
| 445         | TCP      | SMB (file shares, printers) | Never expose to the internet                      |
| 137–139     | UDP, TCP | NetBIOS over TCP/IP         | Legacy; 137/138 UDP, 139 TCP                      |
| 3389        | TCP, UDP | Remote Desktop              |                                                   |
| 5985 / 5986 | TCP      | WinRM HTTP / HTTPS          | PowerShell remoting                               |
| 1688        | TCP      | KMS activation              | Volume licence activation host                    |
| 8530 / 8531 | TCP      | WSUS HTTP / HTTPS           | Defaults on WSUS for Server 2012 and later        |
| 67 / 68     | UDP      | DHCP                        |                                                   |
| 69          | UDP      | TFTP (PXE boot)             | Plus 4011 UDP for PXE with a separate boot server |

## Checks from a member PC

Find a DC for the domain and test the secure channel:

```powershell
nltest /dsgetdc:example.com
Test-ComputerSecureChannel -Verbose
```

Test the main DC ports in one go:

```powershell
53,88,135,389,445,636,3268 | ForEach-Object { Test-NetConnection dc01.example.com -Port $_ -InformationLevel Quiet }
```

Check the SRV records clients use to find DCs:

```powershell
Resolve-DnsName _ldap._tcp.dc._msdcs.example.com -Type SRV
```
