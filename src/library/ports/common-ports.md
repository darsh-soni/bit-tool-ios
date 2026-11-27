---
title: Common ports
pack: Ports and protocols
tags: [ports, tcp, udp, firewall, web, mail, dns, dhcp, ntp, snmp, syslog, sql]
---

Well-known defaults. Services can be moved to other ports, so confirm on the device or firewall.

## Web

| Port | Proto | Service         | Notes                                             |
| ---- | ----- | --------------- | ------------------------------------------------- |
| 80   | TCP   | HTTP            | Plain text. Usually redirects to 443              |
| 443  | TCP   | HTTPS           | TLS                                               |
| 443  | UDP   | HTTP/3 (QUIC)   | Browsers fall back to TCP 443 if UDP is blocked   |
| 8080 | TCP   | HTTP alternate  | Proxies, admin pages (convention, not a standard) |
| 8443 | TCP   | HTTPS alternate | Admin pages (convention, not a standard)          |

## Mail

| Port | Proto | Service          | Notes                                                                      |
| ---- | ----- | ---------------- | -------------------------------------------------------------------------- |
| 25   | TCP   | SMTP             | Server to server. Many ISPs block outbound 25 from home and business lines |
| 587  | TCP   | SMTP submission  | Clients and scanners, STARTTLS + authentication                            |
| 465  | TCP   | SMTPS submission | Implicit TLS (RFC 8314)                                                    |
| 110  | TCP   | POP3             |                                                                            |
| 995  | TCP   | POP3S            | POP3 over TLS                                                              |
| 143  | TCP   | IMAP             |                                                                            |
| 993  | TCP   | IMAPS            | IMAP over TLS                                                              |

Microsoft 365 SMTP AUTH client submission uses `smtp.office365.com` on 587 with STARTTLS.

## Name resolution and addressing

| Port | Proto    | Service               | Notes                                      |
| ---- | -------- | --------------------- | ------------------------------------------ |
| 53   | UDP, TCP | DNS                   | TCP for large answers and zone transfers   |
| 853  | TCP      | DNS over TLS (DoT)    |                                            |
| 443  | TCP      | DNS over HTTPS (DoH)  | Looks like normal HTTPS                    |
| 67   | UDP      | DHCP server           |                                            |
| 68   | UDP      | DHCP client           |                                            |
| 546  | UDP      | DHCPv6 client         |                                            |
| 547  | UDP      | DHCPv6 server         |                                            |
| 5353 | UDP      | mDNS (Bonjour)        | Link-local multicast, printers and AirPlay |
| 5355 | UDP      | LLMNR                 | Windows local name fallback                |
| 137  | UDP      | NetBIOS name service  | Legacy                                     |
| 1900 | UDP      | SSDP (UPnP discovery) |                                            |

## Time, monitoring and logging

| Port | Proto | Service         | Notes                   |
| ---- | ----- | --------------- | ----------------------- |
| 123  | UDP   | NTP             |                         |
| 161  | UDP   | SNMP            | Polling (agent listens) |
| 162  | UDP   | SNMP traps      | Manager listens         |
| 514  | UDP   | Syslog          | Classic, unencrypted    |
| 6514 | TCP   | Syslog over TLS | RFC 5425                |

## Remote access and file transfer

| Port | Proto    | Service                | Notes                                              |
| ---- | -------- | ---------------------- | -------------------------------------------------- |
| 22   | TCP      | SSH, SFTP, SCP         | SFTP runs inside SSH                               |
| 23   | TCP      | Telnet                 | Unencrypted. Avoid                                 |
| 20   | TCP      | FTP data (active mode) |                                                    |
| 21   | TCP      | FTP control            | Passive mode also opens a high data port           |
| 990  | TCP      | FTPS (implicit TLS)    |                                                    |
| 69   | UDP      | TFTP                   | Phone and switch firmware, PXE boot                |
| 3389 | TCP, UDP | RDP                    | Don't expose to the internet; use a VPN or gateway |
| 5900 | TCP      | VNC                    | Display :0. Display :1 is 5901                     |
| 5985 | TCP      | WinRM (HTTP)           | PowerShell remoting                                |
| 5986 | TCP      | WinRM (HTTPS)          |                                                    |

## Printing

| Port | Proto | Service                             | Notes                 |
| ---- | ----- | ----------------------------------- | --------------------- |
| 9100 | TCP   | Raw printing (JetDirect, AppSocket) |                       |
| 631  | TCP   | IPP / IPPS                          | Also used by AirPrint |
| 515  | TCP   | LPD/LPR                             | Legacy                |

## Databases

| Port  | Proto | Service              | Notes                                  |
| ----- | ----- | -------------------- | -------------------------------------- |
| 1433  | TCP   | Microsoft SQL Server | Default instance                       |
| 1434  | UDP   | SQL Server Browser   | Finds named instances on dynamic ports |
| 3306  | TCP   | MySQL / MariaDB      |                                        |
| 5432  | TCP   | PostgreSQL           |                                        |
| 1521  | TCP   | Oracle listener      |                                        |
| 27017 | TCP   | MongoDB              |                                        |
| 6379  | TCP   | Redis                |                                        |

## Authentication and network services

| Port | Proto    | Service               | Notes                   |
| ---- | -------- | --------------------- | ----------------------- |
| 1812 | UDP      | RADIUS authentication | Older gear may use 1645 |
| 1813 | UDP      | RADIUS accounting     | Older gear may use 1646 |
| 49   | TCP      | TACACS+               |                         |
| 179  | TCP      | BGP                   |                         |
| 2049 | TCP, UDP | NFS                   |                         |

## Quick tests

Test a TCP port from Windows:

```powershell
Test-NetConnection mail.example.com -Port 587
```

From macOS or Linux:

```sh
nc -vz mail.example.com 587
```

UDP can't be confirmed this way: there's no handshake, so "no reply" doesn't prove the port is closed.
