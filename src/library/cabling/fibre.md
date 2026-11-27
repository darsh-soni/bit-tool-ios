---
title: Fibre types and connectors
pack: Cabling and Wi-Fi
tags: [fibre, fiber, singlemode, multimode, om3, om4, os2, lc, sc, apc, upc, sfp]
---

## Fibre types and jacket colours

| Type                 | Core / cladding | Usual jacket colour     | Notes                                      |
| -------------------- | --------------- | ----------------------- | ------------------------------------------ |
| OS1 / OS2 singlemode | 9/125 µm        | Yellow                  | Long distance; 1310 and 1550 nm            |
| OM1 multimode        | 62.5/125 µm     | Orange                  | Legacy                                     |
| OM2 multimode        | 50/125 µm       | Orange (grey is common) | Legacy                                     |
| OM3 multimode        | 50/125 µm       | Aqua                    | Laser-optimised; 10G                       |
| OM4 multimode        | 50/125 µm       | Aqua (sometimes violet) | Laser-optimised; longer 10G/40G/100G reach |
| OM5 multimode        | 50/125 µm       | Lime green              | Wideband (SWDM)                            |

Don't mix 62.5 µm and 50 µm fibre in one link.

## Typical reach

| Optic       | Fibre      | Reach                                                |
| ----------- | ---------- | ---------------------------------------------------- |
| 1000BASE-SX | OM1 / OM2  | 275 m / 550 m                                        |
| 1000BASE-LX | Singlemode | 5 km per standard; many LX/LH optics are rated 10 km |
| 10GBASE-SR  | OM3 / OM4  | 300 m / 400 m                                        |
| 10GBASE-LR  | Singlemode | 10 km                                                |

Both ends must use matching optics (same standard and wavelength).

## Connectors

| Connector | Look                                 | Where                                |
| --------- | ------------------------------------ | ------------------------------------ |
| LC        | Small, square, latch; usually duplex | SFP/SFP+ optics, most current panels |
| SC        | Larger square, push-pull             | Older panels, PON/FTTH               |
| ST        | Round bayonet (twist lock)           | Legacy multimode                     |
| MPO / MTP | Rectangular, 12 or 24 fibres         | 40/100G parallel optics, trunks      |
| FC        | Round, threaded                      | Older singlemode, test gear          |

### Connector colours

| Colour | Means                             |
| ------ | --------------------------------- |
| Blue   | Singlemode UPC (flat polish)      |
| Green  | Singlemode APC (8° angled polish) |
| Beige  | Multimode OM1                     |
| Black  | Multimode OM2                     |
| Aqua   | Multimode OM3 / OM4               |
| Lime   | Multimode OM5                     |

**Never mate APC (green) with UPC (blue).** The angles don't match: high loss and possible damage to the end faces.

## Transceivers

| Form factor | Speed    |
| ----------- | -------- |
| SFP         | 1 Gbps   |
| SFP+        | 10 Gbps  |
| SFP28       | 25 Gbps  |
| QSFP+       | 40 Gbps  |
| QSFP28      | 100 Gbps |

BiDi optics send and receive on one strand using two different wavelengths. They come as matched pairs: the two ends are different parts.

## Troubleshooting

- **No link:** swap Tx and Rx (polarity) at one end. Duplex patch cords are A-to-B.
- Inspect and clean every end face before connecting. Dirt is the most common cause of high loss.
- Check the optic's receive level in the switch (digital optical monitoring) against its data sheet.
- **Never look into a fibre or an optic.** Infrared laser light is invisible and can damage your eyes.
