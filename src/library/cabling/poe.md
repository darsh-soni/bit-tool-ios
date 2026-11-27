---
title: PoE classes and wattages
pack: Cabling and Wi-Fi
tags: [poe, poe+, 802.3af, 802.3at, 802.3bt, power over ethernet, budget, class]
---

## Standards

| Standard       | Name          | Max at switch (PSE) | Guaranteed at device (PD) | Pairs used |
| -------------- | ------------- | ------------------- | ------------------------- | ---------- |
| 802.3af        | PoE (Type 1)  | 15.4 W              | 12.95 W                   | 2          |
| 802.3at        | PoE+ (Type 2) | 30 W                | 25.5 W                    | 2          |
| 802.3bt Type 3 | PoE++ / 4PPoE | 60 W                | 51 W                      | 2 or 4     |
| 802.3bt Type 4 | PoE++ / 4PPoE | 90 W                | 71.3 W                    | 4          |

The difference between switch and device power is what the cable may lose over 100 m.

## Classes

| Class | Max at PSE | At PD   | Standard                   |
| ----- | ---------- | ------- | -------------------------- |
| 0     | 15.4 W     | 12.95 W | af (default, unclassified) |
| 1     | 4.0 W      | 3.84 W  | af                         |
| 2     | 7.0 W      | 6.49 W  | af                         |
| 3     | 15.4 W     | 12.95 W | af                         |
| 4     | 30 W       | 25.5 W  | at                         |
| 5     | 45 W       | 40 W    | bt                         |
| 6     | 60 W       | 51 W    | bt                         |
| 7     | 75 W       | 62 W    | bt                         |
| 8     | 90 W       | 71.3 W  | bt                         |

## Planning a switch budget

- Add up the PSE-side power for every device's class, not what the device usually draws. Some switches allocate by class, some by actual draw (or by LLDP negotiation); check the switch's setting.
- Leave headroom (20% is a common rule of thumb) for start-up surges, heaters on outdoor cameras and future devices.
- Check per-port limits too: a PoE+ switch can't power a Class 6 device even if the total budget allows it.

## Gotchas

- **Passive PoE** (fixed 24 V or 48 V on spare pairs, no detection) isn't 802.3 standard and can damage devices that don't expect it. Don't connect passive injectors to ordinary devices.
- 802.3af/at devices work on bt switches; bt devices on older switches may run in a reduced mode or not at all.
- Large bundles of cable carrying high PoE power heat up. Cat6A or better and smaller bundles help.
- Mode A puts power on pins 1-2 and 3-6; Mode B on pins 4-5 and 7-8. Standard devices accept either.
