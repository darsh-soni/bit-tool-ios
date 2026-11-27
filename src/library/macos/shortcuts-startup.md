---
title: Shortcuts and startup options
pack: macOS
tags: [mac, keyboard, shortcuts, recovery, safe mode, startup, apple silicon, intel, nvram]
---

Find out which kind of Mac it is first: Apple menu, About This Mac. "Chip" means Apple silicon (M1 and later); "Processor" means Intel.

## Everyday shortcuts

| Shortcut                  | Does                                       |
| ------------------------- | ------------------------------------------ |
| Command + Space           | Spotlight                                  |
| Command + Option + Esc    | Force Quit window                          |
| Command + Tab             | Switch apps                                |
| Command + \`              | Switch windows of the same app             |
| Control + Command + Q     | Lock the screen                            |
| Command + Shift + 3       | Screenshot of the whole screen             |
| Command + Shift + 4       | Screenshot of an area (Space for a window) |
| Command + Shift + 5       | Screenshot and screen recording toolbar    |
| Control + Command + F     | Full screen                                |
| Command + H / Command + Q | Hide app / quit app                        |
| Command + , (comma)       | The app's settings                         |

## Finder

| Shortcut                  | Does                                          |
| ------------------------- | --------------------------------------------- |
| Command + Shift + G       | Go to folder (type a path such as `/Library`) |
| Command + Shift + .       | Show or hide hidden files                     |
| Command + K               | Connect to server (`smb://`, `afp://`)        |
| Command + I               | Get Info (size, permissions, sharing)         |
| Command + Delete          | Move to Trash                                 |
| Command + Shift + U       | Utilities folder                              |
| Command + Shift + H       | Home folder                                   |
| Option + click Wi-Fi icon | Wi-Fi details: IP, router, channel, RSSI      |

## Apple silicon startup options

Shut down, then press **and hold** the power button (Touch ID) until "Loading startup options" appears.

| Need              | How                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------- |
| macOS Recovery    | Options, Continue                                                                           |
| Safe mode         | Select the startup disk, hold Shift, click "Continue in Safe Mode"                          |
| Other boot disk   | Select the disk, Continue                                                                   |
| Apple Diagnostics | At the startup options screen, press Command + D                                            |
| Share disk        | Recovery, Utilities, Share Disk (replaces target disk mode; connect with USB-C/Thunderbolt) |
| Revive / restore  | DFU mode and Apple Configurator on a second Mac, when Recovery won't start                  |

NVRAM and SMC resets don't apply on Apple silicon: shut down, wait 30 seconds, start again.

## Intel startup keys

Press and hold right after pressing the power button (or during restart):

| Keys                         | Does                                                                       |
| ---------------------------- | -------------------------------------------------------------------------- |
| Command + R                  | macOS Recovery (installed macOS)                                           |
| Option + Command + R         | Internet Recovery, latest macOS compatible with the Mac                    |
| Shift + Option + Command + R | Internet Recovery, the macOS that came with the Mac (or closest available) |
| Option                       | Startup Manager (choose disk, including USB installers)                    |
| Shift                        | Safe mode                                                                  |
| D                            | Apple Diagnostics (Option + D over the internet)                           |
| Option + Command + P + R     | Reset NVRAM (hold about 20 seconds)                                        |
| T                            | Target disk mode                                                           |
| Command + V                  | Verbose boot                                                               |

Intel Macs with a T2 chip block booting from external media by default: change it in Recovery, Utilities, Startup Security Utility.

## Erase and hand over

- **macOS 12 or later, Apple silicon or T2:** System Settings, General, Transfer or Reset, Erase All Content and Settings. Signs out of Apple Account and turns off Find My (Activation Lock).
- **Otherwise:** Recovery, Disk Utility, erase the internal disk, then Reinstall macOS.
- Before handing a Mac back to a reseller or another user, confirm Activation Lock is off and the Mac is released from MDM / Apple Business Manager.
