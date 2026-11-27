---
title: VoIP ports, codecs and QoS
pack: DHCP and VoIP
tags: [voip, sip, rtp, codecs, g.711, g.722, g.729, opus, bandwidth, qos, dscp, ef, sip alg]
---

## Ports

| Port        | Proto    | Use                                                                     |
| ----------- | -------- | ----------------------------------------------------------------------- |
| 5060        | UDP, TCP | SIP signalling                                                          |
| 5061        | TCP      | SIP over TLS                                                            |
| 10000–20000 | UDP      | RTP media: common range, but vendor-specific; check the PBX or provider |
| 3478        | UDP      | STUN / TURN (NAT discovery and relay)                                   |
| 69          | UDP      | TFTP phone provisioning (older phones)                                  |
| 80 / 443    | TCP      | HTTP(S) phone provisioning                                              |

RTP uses an even port for each media stream and RTCP the next odd port. SRTP (encrypted media) uses the same ports.

## Codecs and bandwidth

Per call, **each direction**, at the usual 20 ms packets. "On the wire" includes IP, UDP and RTP headers plus Ethernet framing.

| Codec | Audio          | Payload               | On the wire (Ethernet)                               | Notes                                                                 |
| ----- | -------------- | --------------------- | ---------------------------------------------------- | --------------------------------------------------------------------- |
| G.711 | Narrowband     | 64 kbps               | about 87 kbps                                        | µ-law (North America) or A-law; no compression, best compatibility    |
| G.722 | Wideband (HD)  | 64 kbps               | about 87 kbps                                        | HD voice at the same bandwidth as G.711                               |
| G.729 | Narrowband     | 8 kbps                | about 31 kbps                                        | Compressed; lower quality, can't carry fax or DTMF tones in band well |
| Opus  | Narrow to full | 6–510 kbps (variable) | roughly 40–60 kbps for typical voice <!-- verify --> | Adapts to the network; used by Teams-style and WebRTC clients         |

Rule of thumb for planning: **100 kbps per G.711 call in each direction**, and keep voice under about a third of the slowest link. Over VPNs add the tunnel overhead.

Targets for good call quality: one-way latency under 150 ms, jitter under 30 ms, packet loss under 1%.

## QoS markings (DSCP)

| Traffic                          | DSCP name | DSCP value | ToS byte (hex) |
| -------------------------------- | --------- | ---------- | -------------- |
| Voice media (RTP)                | EF        | 46         | 184 (0xB8)     |
| Video                            | AF41      | 34         | 136 (0x88)     |
| Call signalling (SIP)            | CS3       | 24         | 96 (0x60)      |
| Signalling (older Cisco designs) | AF31      | 26         | 104 (0x68)     |
| Best effort                      | DF (CS0)  | 0          | 0              |

- Markings only help where every hop honours them: switches, firewall and WAN. On the public internet they are usually ignored, so shape traffic on the firewall's upload side.
- Phones usually mark their own traffic. Windows softphones need a QoS policy (Group Policy or Intune) to mark.
- On Wi-Fi, WMM maps EF to the Voice access category.

## Common problems

| Symptom                           | Likely cause                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| One-way or no audio               | RTP blocked or NAT gives the wrong public address; turn off SIP ALG unless the provider says otherwise |
| Calls drop at about 30 seconds    | The 200 OK's ACK isn't arriving: NAT or SIP ALG problem                                                |
| Calls drop after several minutes  | UDP NAT timeout is shorter than the phone's re-registration or keep-alive interval                     |
| Phones lose registration randomly | Same as above; or a firewall's SIP inspection                                                          |
| Choppy or robotic audio           | Jitter or packet loss: check the upload link and QoS                                                   |
| Echo                              | Usually acoustic (handset or speakerphone) or an analogue gateway, not the network                     |
| DTMF (menu keys) not recognised   | DTMF method mismatch: RFC 2833 / RFC 4733 vs SIP INFO vs in-band                                       |
