---
title: Run commands and ms-settings
pack: Windows
tags: [windows, run, win+r, msc, cpl, control panel, ms-settings, shortcuts]
---

Press **Win + R**, type the command, press Enter. Add **Ctrl + Shift + Enter** to run it as administrator.

## Control Panel applets (.cpl)

| Command            | Opens                                             |
| ------------------ | ------------------------------------------------- |
| `appwiz.cpl`       | Programs and Features (uninstall)                 |
| `ncpa.cpl`         | Network Connections (adapters)                    |
| `sysdm.cpl`        | System Properties (computer name, domain, remote) |
| `inetcpl.cpl`      | Internet Options (proxy, trusted sites)           |
| `firewall.cpl`     | Windows Defender Firewall                         |
| `powercfg.cpl`     | Power Options                                     |
| `mmsys.cpl`        | Sound devices                                     |
| `timedate.cpl`     | Date and Time                                     |
| `main.cpl`         | Mouse                                             |
| `control`          | Control Panel                                     |
| `control printers` | Devices and Printers                              |
| `netplwiz`         | User Accounts (also `control userpasswords2`)     |

## Management consoles (.msc)

| Command               | Opens                                            |
| --------------------- | ------------------------------------------------ |
| `compmgmt.msc`        | Computer Management                              |
| `devmgmt.msc`         | Device Manager                                   |
| `diskmgmt.msc`        | Disk Management                                  |
| `services.msc`        | Services                                         |
| `eventvwr.msc`        | Event Viewer                                     |
| `taskschd.msc`        | Task Scheduler                                   |
| `lusrmgr.msc`         | Local Users and Groups (not on Home editions)    |
| `gpedit.msc`          | Local Group Policy Editor (not on Home editions) |
| `secpol.msc`          | Local Security Policy                            |
| `rsop.msc`            | Resultant Set of Policy                          |
| `certmgr.msc`         | Certificates, current user                       |
| `certlm.msc`          | Certificates, local computer                     |
| `wf.msc`              | Firewall with Advanced Security                  |
| `fsmgmt.msc`          | Shared Folders                                   |
| `perfmon.msc`         | Performance Monitor                              |
| `printmanagement.msc` | Print Management                                 |
| `dsa.msc`             | AD Users and Computers (RSAT)                    |
| `gpmc.msc`            | Group Policy Management (RSAT)                   |
| `dnsmgmt.msc`         | DNS Manager (RSAT)                               |
| `dhcpmgmt.msc`        | DHCP (RSAT)                                      |

## Other tools

| Command                    | Opens                                                         |
| -------------------------- | ------------------------------------------------------------- |
| `msinfo32`                 | System Information (model, BIOS, serial-related details)      |
| `winver`                   | Windows version and build                                     |
| `msconfig`                 | System Configuration (boot options)                           |
| `resmon`                   | Resource Monitor                                              |
| `taskmgr`                  | Task Manager                                                  |
| `regedit`                  | Registry Editor                                               |
| `mstsc`                    | Remote Desktop Connection                                     |
| `msra`                     | Windows Remote Assistance                                     |
| `cleanmgr`                 | Disk Cleanup                                                  |
| `mdsched`                  | Windows Memory Diagnostic                                     |
| `rstrui`                   | System Restore                                                |
| `optionalfeatures`         | Windows Features                                              |
| `systempropertiesadvanced` | Advanced system settings (environment variables, performance) |
| `dxdiag`                   | DirectX Diagnostic (graphics, drivers)                        |

## Folders

| Command                | Opens                         |
| ---------------------- | ----------------------------- |
| `%temp%`               | Current user's temp folder    |
| `%appdata%`            | Roaming AppData               |
| `%localappdata%`       | Local AppData                 |
| `%programdata%`        | ProgramData                   |
| `shell:startup`        | Current user's Startup folder |
| `shell:common startup` | All users' Startup folder     |
| `shell:sendto`         | Send to menu items            |

## ms-settings: links (Settings app)

Type these in Win + R, or run `start ms-settings:windowsupdate` from a command prompt.

| URI                                 | Opens                                   |
| ----------------------------------- | --------------------------------------- |
| `ms-settings:`                      | Settings home                           |
| `ms-settings:network-status`        | Network status                          |
| `ms-settings:network-wifi`          | Wi-Fi                                   |
| `ms-settings:network-ethernet`      | Ethernet                                |
| `ms-settings:network-vpn`           | VPN                                     |
| `ms-settings:network-proxy`         | Proxy                                   |
| `ms-settings:network-airplanemode`  | Airplane mode                           |
| `ms-settings:windowsupdate`         | Windows Update                          |
| `ms-settings:windowsupdate-history` | Update history                          |
| `ms-settings:windowsupdate-options` | Update advanced options                 |
| `ms-settings:appsfeatures`          | Installed apps                          |
| `ms-settings:defaultapps`           | Default apps                            |
| `ms-settings:startupapps`           | Startup apps                            |
| `ms-settings:optionalfeatures`      | Optional features                       |
| `ms-settings:display`               | Display                                 |
| `ms-settings:sound`                 | Sound                                   |
| `ms-settings:printers`              | Printers and scanners                   |
| `ms-settings:bluetooth`             | Bluetooth and devices                   |
| `ms-settings:workplace`             | Access work or school (Entra join, MDM) |
| `ms-settings:emailandaccounts`      | Email and accounts                      |
| `ms-settings:signinoptions`         | Sign-in options (PIN, Hello)            |
| `ms-settings:otherusers`            | Other users                             |
| `ms-settings:dateandtime`           | Date and time                           |
| `ms-settings:about`                 | About (device name, specs, edition)     |
| `ms-settings:storagesense`          | Storage                                 |
| `ms-settings:powersleep`            | Power and sleep                         |
| `ms-settings:windowsdefender`       | Windows Security                        |
| `ms-settings:recovery`              | Recovery (reset this PC)                |
| `ms-settings:activation`            | Activation                              |
| `ms-settings:troubleshoot`          | Troubleshoot                            |
| `ms-settings:remotedesktop`         | Remote Desktop                          |
| `ms-settings:privacy-microphone`    | Microphone privacy                      |
| `ms-settings:privacy-webcam`        | Camera privacy                          |
| `ms-settings:notifications`         | Notifications                           |
