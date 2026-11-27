---
title: Key Event IDs
pack: Windows
tags: [event viewer, event id, security log, logon, lockout, 4625, 4740, shutdown, crash]
---

Open Event Viewer with `eventvwr.msc`. Security events on a domain account (lockouts, Kerberos) are logged on the domain controllers; local logons are logged on the PC itself.

## Security log: logons

| ID          | Meaning                                                                      |
| ----------- | ---------------------------------------------------------------------------- |
| 4624        | Successful logon                                                             |
| 4625        | Failed logon                                                                 |
| 4634        | Logoff                                                                       |
| 4647        | User-initiated logoff                                                        |
| 4648        | Logon with explicit credentials (runas, mapped drive with other credentials) |
| 4672        | Special privileges assigned to new logon (admin-level logon)                 |
| 4778 / 4779 | Session reconnected / disconnected (Remote Desktop, fast user switching)     |
| 4800 / 4801 | Workstation locked / unlocked                                                |

### Logon types (in 4624 and 4625)

| Type | Meaning                                                         |
| ---- | --------------------------------------------------------------- |
| 2    | Interactive (at the keyboard)                                   |
| 3    | Network (file share, most server access)                        |
| 4    | Batch (scheduled task)                                          |
| 5    | Service                                                         |
| 7    | Unlock                                                          |
| 8    | Network cleartext (e.g. basic authentication)                   |
| 9    | New credentials (`runas /netonly`)                              |
| 10   | Remote interactive (Remote Desktop)                             |
| 11   | Cached interactive (cached domain credentials, no DC reachable) |

### Failure codes (4625 Status / Sub Status)

| Code       | Meaning                                        |
| ---------- | ---------------------------------------------- |
| 0xC000006A | Wrong password                                 |
| 0xC0000064 | User name doesn't exist                        |
| 0xC000006D | Bad user name or password (see the sub status) |
| 0xC0000234 | Account locked out                             |
| 0xC0000072 | Account disabled                               |
| 0xC0000193 | Account expired                                |
| 0xC0000071 | Password expired                               |
| 0xC0000224 | User must change password at next logon        |
| 0xC000006F | Outside allowed logon hours                    |
| 0xC0000070 | Not allowed from this workstation              |

## Security log: accounts and groups

| ID   | Meaning                                                            |
| ---- | ------------------------------------------------------------------ |
| 4720 | User account created                                               |
| 4722 | User account enabled                                               |
| 4725 | User account disabled                                              |
| 4726 | User account deleted                                               |
| 4738 | User account changed                                               |
| 4723 | User tried to change their own password                            |
| 4724 | Password reset by someone else                                     |
| 4740 | Account locked out (on a DC: "Caller Computer Name" is the source) |
| 4767 | Account unlocked                                                   |
| 4728 | Member added to a security-enabled global group                    |
| 4732 | Member added to a security-enabled local group                     |
| 4756 | Member added to a security-enabled universal group                 |
| 4768 | Kerberos ticket (TGT) requested                                    |
| 4769 | Kerberos service ticket requested                                  |
| 4771 | Kerberos pre-authentication failed (often a wrong password)        |
| 4776 | NTLM credential validation                                         |
| 4688 | New process created (if process auditing is on)                    |
| 4697 | Service installed                                                  |
| 4719 | Audit policy changed                                               |
| 1102 | Security log cleared                                               |

## System log: startup, shutdown and crashes

| ID   | Source       | Meaning                                                                      |
| ---- | ------------ | ---------------------------------------------------------------------------- |
| 6005 | EventLog     | Event Log service started (boot)                                             |
| 6006 | EventLog     | Event Log service stopped (clean shutdown)                                   |
| 6008 | EventLog     | The previous shutdown was unexpected                                         |
| 6009 | EventLog     | Windows version at boot                                                      |
| 6013 | EventLog     | System uptime                                                                |
| 1074 | User32       | Restart or shutdown started by a user or a program (names it and the reason) |
| 41   | Kernel-Power | Rebooted without a clean shutdown (power loss, hang, crash)                  |
| 1001 | BugCheck     | Recovered from a blue screen (stop code and dump file)                       |

## System log: services, disks and network

| ID          | Source                  | Meaning                                            |
| ----------- | ----------------------- | -------------------------------------------------- |
| 7000        | Service Control Manager | Service failed to start                            |
| 7001        | Service Control Manager | Service depends on one that failed                 |
| 7009 / 7011 | Service Control Manager | Timeout waiting for a service                      |
| 7031 / 7034 | Service Control Manager | Service terminated unexpectedly                    |
| 7036        | Service Control Manager | Service entered running or stopped state           |
| 7040        | Service Control Manager | Service start type changed                         |
| 7045        | Service Control Manager | New service installed                              |
| 7           | Disk                    | Bad block on a disk                                |
| 51          | Disk                    | Error during paging operation                      |
| 129         | storage driver          | Reset issued to the storage device                 |
| 153         | Disk                    | I/O retried                                        |
| 1014        | DNS Client Events       | Name resolution timed out                          |
| 4199        | Tcpip                   | IP address conflict                                |
| 5719        | NETLOGON                | No domain controller available                     |
| 1129        | GroupPolicy             | Group Policy failed: no network connection to a DC |
| 10016       | DistributedCOM          | DCOM permission warning. Usually harmless noise    |
| 19 / 20     | WindowsUpdateClient     | Update installed / update failed <!-- verify -->   |

## Application log

| ID    | Source            | Meaning                                        |
| ----- | ----------------- | ---------------------------------------------- |
| 1000  | Application Error | App crashed (names the faulting module)        |
| 1002  | Application Hang  | App stopped responding                         |
| 1026  | .NET Runtime      | .NET app crashed                               |
| 11707 | MsiInstaller      | Install completed successfully                 |
| 11724 | MsiInstaller      | Removal completed successfully <!-- verify --> |

## Other logs

| Log                                                  | ID                | Meaning                                                |
| ---------------------------------------------------- | ----------------- | ------------------------------------------------------ |
| Microsoft-Windows-Windows Defender/Operational       | 1116 / 1117       | Malware detected / action taken                        |
| Microsoft-Windows-Windows Defender/Operational       | 5001              | Real-time protection turned off                        |
| TerminalServices-LocalSessionManager/Operational     | 21 / 23 / 24 / 25 | RDP logon / logoff / disconnected / reconnected        |
| TerminalServices-RemoteConnectionManager/Operational | 1149              | RDP network authentication succeeded (shows source IP) |

## PowerShell

Failed logons in the last 24 hours:

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4625; StartTime = (Get-Date).AddDays(-1) }
```

Recent shutdowns and unexpected restarts:

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 41, 1074, 6008 } -MaxEvents 20 |
  Format-Table TimeCreated, Id, Message -Wrap
```

Last boot time:

```powershell
(Get-CimInstance Win32_OperatingSystem).LastBootUpTime
```
