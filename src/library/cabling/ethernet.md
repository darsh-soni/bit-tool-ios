---
title: Ethernet pinouts and cable categories
pack: Cabling and Wi-Fi
tags: [t568a, t568b, pinout, rj45, cat5e, cat6, cat6a, crossover, plenum, ft6]
---

## T568A and T568B

Hold the plug with the clip facing down, the gold contacts on top and the cable towards you: pin 1 is on the left.

| Pin | T568B        | T568A        | 10/100 use | Gigabit pair |
| --- | ------------ | ------------ | ---------- | ------------ |
| 1   | White/orange | White/green  | Transmit + | Pair A       |
| 2   | Orange       | Green        | Transmit − | Pair A       |
| 3   | White/green  | White/orange | Receive +  | Pair B       |
| 4   | Blue         | Blue         | Not used   | Pair C       |
| 5   | White/blue   | White/blue   | Not used   | Pair C       |
| 6   | Green        | Orange       | Receive −  | Pair B       |
| 7   | White/brown  | White/brown  | Not used   | Pair D       |
| 8   | Brown        | Brown        | Not used   | Pair D       |

- **Straight-through:** same standard on both ends (B–B is the usual choice; never mix within one site without a reason).
- **Crossover:** A on one end, B on the other. Rarely needed: most ports auto-detect (Auto MDI-X).
- Only the orange and green pairs swap between A and B. Blue and brown stay put.
- 10/100 uses pins 1, 2, 3, 6. Gigabit and faster use all four pairs, so a cable with one bad pair can still link at 100 Mbps.

## Cable categories

| Category  | Bandwidth      | Typical use (100 m channel unless noted)         |
| --------- | -------------- | ------------------------------------------------ |
| Cat5e     | 100 MHz        | 1 Gbps; 2.5 Gbps (2.5GBASE-T)                    |
| Cat6      | 250 MHz        | 1 Gbps; 10 Gbps up to about 55 m                 |
| Cat6A     | 500 MHz        | 10 Gbps at 100 m                                 |
| Cat7 / 7A | 600 / 1000 MHz | ISO classes F / FA, not TIA categories. Shielded |
| Cat8      | 2000 MHz       | 25/40 Gbps up to 30 m (data centre)              |

A channel is at most 100 m: a 90 m permanent link plus up to 10 m of patch cords.

## Jackets and fire ratings

| US (NEC)     | Canada (CSA)                                                | Where                                 |
| ------------ | ----------------------------------------------------------- | ------------------------------------- |
| CMP (plenum) | FT6                                                         | Air-handling spaces (plenum ceilings) |
| CMR (riser)  | No direct equivalent (UL 1666 riser test); check local code | Vertical runs between floors          |
| CMG          | FT4                                                         | General building use                  |
| CM / CMH     | FT1                                                         | Lowest common rating                  |

LSZH (low smoke, zero halogen) is common outside North America. Use the rating the building code and the site's spec require; a higher rating can always replace a lower one.

## Solid vs stranded

- **Solid:** horizontal runs and punch-downs (keystones, patch panels).
- **Stranded:** patch cords. More flexible, higher loss, keep short.
- Use plugs made for the conductor type (solid or stranded).

## Common tester results

| Fault         | Meaning                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Open          | A conductor isn't connected                                                                                              |
| Short         | Two conductors touch                                                                                                     |
| Reversed pair | The two wires of one pair are swapped (e.g. 1↔2)                                                                         |
| Crossed pairs | Pairs land on the wrong pins (e.g. 1/2 ↔ 3/6)                                                                            |
| Split pair    | Continuity is right but wires from different pairs are used together. Passes a simple continuity tester, fails crosstalk |
