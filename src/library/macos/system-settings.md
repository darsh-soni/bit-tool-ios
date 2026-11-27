---
title: Where settings live
pack: macOS
tags: [mac, system settings, privacy, full disk access, filevault, sharing, login items]
---

macOS 13 Ventura renamed System Preferences to **System Settings** and moved many panes. Paths below are for macOS 13 and later; names can shift slightly between versions. The search field at the top of the sidebar finds any setting.

## General

| Setting                                                             | Where                                                                                 |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| macOS version, serial number                                        | General, About                                                                        |
| Software updates, automatic updates                                 | General, Software Update                                                              |
| Storage used, recommendations                                       | General, Storage                                                                      |
| Apps that open at login, background items                           | General, Login Items (Login Items & Extensions in macOS 15) <!-- verify -->           |
| Screen Sharing, File Sharing, Remote Login (SSH), Remote Management | General, Sharing                                                                      |
| Local hostname (`.local` name)                                      | General, Sharing, Local hostname, Edit                                                |
| Date, time and time zone                                            | General, Date & Time                                                                  |
| Time Machine                                                        | General, Time Machine                                                                 |
| Startup disk                                                        | General, Startup Disk                                                                 |
| MDM and configuration profiles                                      | General, Device Management (Privacy & Security, Profiles in macOS 13) <!-- verify --> |
| Erase All Content and Settings                                      | General, Transfer or Reset                                                            |

## Privacy and security

| Setting                                              | Where                                                                              |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------- |
| FileVault (disk encryption)                          | Privacy & Security, FileVault                                                      |
| Full Disk Access (backup, AV and RMM agents)         | Privacy & Security, Full Disk Access                                               |
| Screen recording (remote support tools)              | Privacy & Security, Screen Recording (Screen & System Audio Recording in macOS 15) |
| Accessibility (remote control of mouse and keyboard) | Privacy & Security, Accessibility                                                  |
| Allow an app that Gatekeeper blocked                 | Privacy & Security, Security section, "Open Anyway"                                |
| Allow a system extension (VPN, AV)                   | Privacy & Security, Security section, or General, Login Items, Extensions          |
| Location Services                                    | Privacy & Security, Location Services                                              |

Remote support tools usually need Screen Recording **and** Accessibility. On a managed Mac, MDM can grant Full Disk Access and Accessibility with a PPPC profile, but Screen Recording can only be pre-approved for standard users to allow, not silently granted.

## Network

| Setting                                       | Where                                              |
| --------------------------------------------- | -------------------------------------------------- |
| IP address, DNS, proxies for Wi-Fi            | Network, Wi-Fi, Details (next to the network)      |
| IP address, DNS for Ethernet                  | Network, Ethernet, Details                         |
| Forget a Wi-Fi network                        | Network, Wi-Fi, Details, Forget This Network       |
| Private Wi-Fi address                         | Network, Wi-Fi, Details                            |
| VPN connections                               | Network, VPN (or VPN & Filters)                    |
| Firewall                                      | Network, Firewall                                  |
| Service order (which connection is preferred) | Network, "…" menu at the bottom, Set Service Order |

## Users and sign-in

| Setting                                    | Where                                   |
| ------------------------------------------ | --------------------------------------- |
| Add or remove users, make admin            | Users & Groups                          |
| Automatic login (off when FileVault is on) | Users & Groups, Automatically log in as |
| Lock screen, require password after sleep  | Lock Screen                             |
| Touch ID, change login password            | Touch ID & Password                     |
| Apple Account (iCloud, Find My)            | Top of the sidebar, the user's name     |

## Devices

| Setting                           | Where                                           |
| --------------------------------- | ----------------------------------------------- |
| Printers                          | Printers & Scanners                             |
| Displays, arrangement, resolution | Displays                                        |
| Sound input and output            | Sound                                           |
| Battery health, Low Power Mode    | Battery                                         |
| Energy, wake for network access   | Battery, Options (laptops) or Energy (desktops) |
| Keyboard, input sources           | Keyboard                                        |
