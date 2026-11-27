---
title: DHCP basics and options
pack: DHCP and VoIP
tags: [dhcp, dora, lease, ip helper, relay, option 43, option 66, option 150, pxe, wpad]
---

DHCP uses UDP 67 (server) and UDP 68 (client). A client that gets no answer gives itself an APIPA address in `169.254.0.0/16`.

## How a lease works (DORA)

1. **Discover:** the client broadcasts "any DHCP servers?"
2. **Offer:** each server that has a free address offers one.
3. **Request:** the client broadcasts which offer it takes.
4. **Acknowledge:** the server confirms, with the lease time and options.

At 50% of the lease (T1) the client renews directly with its server; at 87.5% (T2) it broadcasts to any server (rebind). When the lease ends without a renewal, the client drops the address.

**Two servers answering** (a home router plugged in, a firewall and a Windows server both serving) gives random wrong gateways or DNS. Compare the "DHCP server" in `ipconfig /all` on a few clients.

## Relay (IP helper)

Broadcasts don't cross routers. On each VLAN that has no DHCP server, the router or layer 3 switch relays requests to the server as unicast and fills in its own interface address (`giaddr`), which tells the server which scope to use.

```text
interface Vlan20
 ip helper-address 192.0.2.10
 ip helper-address 192.0.2.11
```

That's Cisco IOS syntax; other vendors call it DHCP relay. Add one line per DHCP server, and make sure a scope exists on the server for that VLAN's subnet.

## Common options

| Option | Name                        | Used for                                                                              |
| ------ | --------------------------- | ------------------------------------------------------------------------------------- |
| 1      | Subnet mask                 |                                                                                       |
| 3      | Router                      | Default gateway                                                                       |
| 6      | DNS servers                 | Up to several, in order                                                               |
| 15     | Domain name                 | DNS suffix (e.g. `corp.example.com`)                                                  |
| 42     | NTP servers                 | IP addresses of time servers (option 4 is the old Time protocol, not NTP)             |
| 43     | Vendor-specific information | Format set by the vendor: wireless APs finding their controller, some phones          |
| 51     | Lease time                  | In seconds (86400 = 1 day)                                                            |
| 60     | Vendor class identifier     | Sent by the client to say what it is (e.g. `PXEClient`); server can answer per vendor |
| 66     | TFTP server name            | Phone provisioning server or PXE boot server; many phones also accept a URL           |
| 67     | Boot file name              | PXE boot file                                                                         |
| 119    | Domain search list          | Extra DNS suffixes; Windows clients have historically ignored it <!-- verify -->      |
| 120    | SIP servers                 | SIP proxy for phones (RFC 3361)                                                       |
| 121    | Classless static routes     | Extra routes pushed to clients (RFC 3442)                                             |
| 150    | TFTP server address         | Cisco phones and devices: list of TFTP server IPs                                     |
| 252    | WPAD                        | Proxy auto-config URL, e.g. `http://wpad.example.com/wpad.dat`                        |

Option 43 hex values depend on the vendor and sometimes on the model: use the vendor's DHCP guide for the AP or phone. A wrong option 43 usually means the AP comes up but never joins the controller.

## PXE network boot

- The client asks for a boot file; the reply gives the server (`next-server`, option 66) and file (option 67).
- **BIOS and UEFI need different files.** Legacy BIOS clients need a BIOS loader; UEFI needs a `.efi` loader. One fixed option 67 only works for one of them.
- Better: let the server pick by the client architecture (option 93): `0` BIOS, `7` or `9` UEFI x64, `11` UEFI ARM64. Windows DHCP does this with policies on the vendor class; many PXE servers do it themselves.
- **Microsoft WDS / MECM:** Microsoft recommends IP helpers that point at the PXE server over options 66/67, so the PXE server answers with the right file itself.
- Examples of loaders: WDS uses `wdsnbp` (a `.com` file) for BIOS and `wdsmgfw.efi` for UEFI; iPXE uses `undionly.kpxe` for BIOS and `ipxe.efi` for UEFI.
- Secure Boot UEFI clients only run signed loaders.
- If DHCP and PXE run on the same server, the PXE server needs option 60 set to `PXEClient`.

## Commands

```powershell
Get-DhcpServerv4Scope
Get-DhcpServerv4Lease -ScopeId 192.0.2.0
Get-DhcpServerv4OptionValue -ScopeId 192.0.2.0
Get-DhcpServerv4ScopeStatistics
```

Windows DHCP server (DhcpServer module, run on the server or with RSAT). `ScopeStatistics` shows percentage in use: a full scope looks like random clients getting APIPA addresses.

```sh
ipconfig getpacket en0
```

macOS: shows the full DHCP answer, including options. On Windows, `ipconfig /all` shows the DHCP server, lease times, gateway and DNS.
