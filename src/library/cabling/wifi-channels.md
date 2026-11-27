---
title: Wi-Fi channels
pack: Cabling and Wi-Fi
tags: [wi-fi, wifi, channels, 2.4 ghz, 5 ghz, 6 ghz, dfs, psc, wi-fi 6e, wi-fi 7]
---

General rules for Canada and the US. Exact channels and power limits depend on the regulator, the access point's country setting and its certification.

## Generations

| Name     | Standard | Bands                                       |
| -------- | -------- | ------------------------------------------- |
| Wi-Fi 4  | 802.11n  | 2.4 and 5 GHz                               |
| Wi-Fi 5  | 802.11ac | 5 GHz                                       |
| Wi-Fi 6  | 802.11ax | 2.4 and 5 GHz                               |
| Wi-Fi 6E | 802.11ax | Adds 6 GHz                                  |
| Wi-Fi 7  | 802.11be | 2.4, 5 and 6 GHz; 320 MHz channels in 6 GHz |

## 2.4 GHz

- Channels **1 to 11** in North America.
- Only **1, 6 and 11** don't overlap. Use only those three.
- Use **20 MHz** wide channels. 40 MHz in 2.4 GHz overlaps almost the whole band.
- Shared with Bluetooth, microwaves and many other devices: expect interference.

## 5 GHz

| Band               | Channels (20 MHz)       | Notes                                                                                              |
| ------------------ | ----------------------- | -------------------------------------------------------------------------------------------------- |
| UNII-1             | 36, 40, 44, 48          | No DFS                                                                                             |
| UNII-2A            | 52, 56, 60, 64          | DFS                                                                                                |
| UNII-2C (extended) | 100 to 144              | DFS. Canada allowed 120, 124, 128 from July 2025 (RSS-247 Issue 4); older gear may still skip them |
| UNII-3             | 149, 153, 157, 161, 165 | No DFS                                                                                             |

Wider channels bond neighbours:

| Width   | Channel groups                                         |
| ------- | ------------------------------------------------------ |
| 40 MHz  | 36+40, 44+48, 52+56, 60+64, 100+104 … 149+153, 157+161 |
| 80 MHz  | 36–48, 52–64, 100–112, 116–128, 132–144, 149–161       |
| 160 MHz | 36–64, 100–128                                         |

For busy offices, 20 or 40 MHz gives more non-overlapping channels and usually better results than 80 MHz.

### DFS (Dynamic Frequency Selection)

- DFS channels are shared with radar. The access point listens for radar (usually 60 seconds) before using one.
- If it detects radar it must leave the channel and avoid it for 30 minutes. Clients briefly disconnect or move.
- Near airports, ports or weather radar, frequent DFS hits are a reason to stick to UNII-1 and UNII-3.
- Some older clients can't use DFS channels at all.

## 6 GHz (Wi-Fi 6E and 7)

- 5925–7125 MHz is open for Wi-Fi in both Canada and the US.
- 20 MHz channel numbers are **1, 5, 9 … 233** (every fourth number): 59 channels of 20 MHz, 29 of 40, 14 of 80, 7 of 160.
- **Preferred scanning channels (PSC):** 5, 21, 37, 53, 69, 85, 101, 117, 133, 149, 165, 181, 197, 213, 229 (every 16th). Clients scan these first, so put 6 GHz-only networks on a PSC.
- **WPA3 is required** on 6 GHz (or OWE for open networks). A WPA2-only SSID won't appear there.
- Most indoor access points run at Low Power Indoor (LPI). Outdoor and Standard Power use need automated frequency coordination (AFC).
- Only Wi-Fi 6E and Wi-Fi 7 clients can see 6 GHz.

## Design rules of thumb

- Aim for about **−67 dBm** or stronger signal and **25 dB** or better SNR where people use voice and video.
- Too much power causes more problems than too little: clients hear the AP but the AP can't hear the client.
- Neighbouring APs on the same channel share airtime. Plan channels before adding more APs.
- On a Windows laptop, `netsh wlan show interfaces` shows the current channel, band and signal.
