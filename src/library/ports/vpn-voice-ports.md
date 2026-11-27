---
title: VPN and voice ports
pack: Ports and protocols
tags: [ports, vpn, ipsec, ike, nat-t, openvpn, wireguard, sstp, sip, rtp, voip, teams]
---

## VPN

| Port / protocol | Proto        | Used by                     | Notes                                                                 |
| --------------- | ------------ | --------------------------- | --------------------------------------------------------------------- |
| 500             | UDP          | IKE (IPsec key exchange)    | IKEv1 and IKEv2                                                       |
| 4500            | UDP          | IPsec NAT traversal (NAT-T) | ESP wrapped in UDP when there's NAT in the path                       |
| IP protocol 50  | ESP          | IPsec data                  | Not a port: a separate IP protocol. Blocked by many NATs, hence NAT-T |
| IP protocol 51  | AH           | IPsec authentication header | Rare; doesn't survive NAT                                             |
| 1194            | UDP (or TCP) | OpenVPN                     | Default; often moved to 443 TCP to get through strict firewalls       |
| 51820           | UDP          | WireGuard                   | Common default; set per tunnel                                        |
| 443             | TCP          | SSTP (Windows)              | VPN inside HTTPS; also used by many SSL VPNs                          |
| 1701            | UDP          | L2TP                        | Normally inside IPsec (L2TP/IPsec): also needs 500 and 4500           |
| 1723            | TCP          | PPTP                        | Plus GRE (IP protocol 47). Insecure and obsolete: don't use           |

Site-to-site IPsec through a firewall needs UDP 500, UDP 4500 and, without NAT, ESP (protocol 50).

## Voice (SIP and RTP)

| Port        | Proto    | Service        | Notes                                                                |
| ----------- | -------- | -------------- | -------------------------------------------------------------------- |
| 5060        | UDP, TCP | SIP signalling |                                                                      |
| 5061        | TCP      | SIP over TLS   |                                                                      |
| 10000–20000 | UDP      | RTP media      | Vendor-specific; this range is common. Check the phone system's docs |
| 3478        | UDP      | STUN / TURN    | NAT discovery and media relay                                        |

Common voice problems:

- **One-way or no audio:** RTP is blocked or NAT rewrites the wrong address. Turn off SIP ALG on the firewall unless the provider says to use it.
- **Calls drop after about 30 seconds or a few minutes:** a SIP re-INVITE or keep-alive isn't getting through, or a UDP NAT timeout is shorter than the phone's registration interval.

## Microsoft Teams media

Teams calls and meetings prefer UDP 3478–3481 to Microsoft's media relays, then fall back to TCP 443 (3478 STUN, 3479 audio, 3480 video, 3481 screen sharing).
Blocking those UDP ports doesn't break calls but makes quality worse.

## Quick test

```powershell
Test-NetConnection vpn.example.com -Port 443
```

UDP-only services (IKE, WireGuard, RTP) can't be checked with a TCP test. Use the VPN client's log or a packet capture.
