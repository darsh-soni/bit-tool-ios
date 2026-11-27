---
title: Terminal admin commands
pack: macOS
tags: [mac, terminal, networksetup, scutil, dns, softwareupdate, diskutil, profiles, mdm, fdesetup]
---

Run in Terminal (Applications, Utilities). `sudo` asks for an admin password and shows nothing as you type. Interface names: `en0` is usually Wi-Fi on laptops and built-in Ethernet on desktops; check with `networksetup -listallhardwareports`.

## Network configuration

```sh
networksetup -listallhardwareports
networksetup -listallnetworkservices
networksetup -getinfo "Wi-Fi"
ipconfig getifaddr en0
ipconfig getpacket en0
```

`getpacket` shows the DHCP lease: server, router, DNS, lease time. No output means the interface didn't get DHCP.

Renew DHCP and set or clear DNS servers (service names come from `-listallnetworkservices`):

```sh
sudo ipconfig set en0 DHCP
sudo networksetup -setdnsservers "Wi-Fi" 1.1.1.1 8.8.8.8
sudo networksetup -setdnsservers "Wi-Fi" empty
```

`empty` goes back to the DNS servers from DHCP.

## DNS

```sh
scutil --dns
dscacheutil -q host -a name example.com
dig example.com MX
dig @1.1.1.1 example.com
```

`scutil --dns` lists every resolver, including per-domain ones added by VPNs and MDM. `dig` and `nslookup` bypass the system resolver; `dscacheutil -q host` uses it, like apps do.

Flush the DNS cache:

```sh
sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder
```

## Routes, connections, reachability

```sh
route -n get default
netstat -rn -f inet
lsof -nP -iTCP -sTCP:LISTEN
ping -c 5 192.0.2.1
traceroute -n example.com
nc -vz example.com 443
networkQuality
```

`nc -vz` tests a TCP port. `networkQuality` (macOS 12+) runs Apple's built-in speed and responsiveness test.

Wi-Fi details (SSID, channel, RSSI, noise): hold Option and click the Wi-Fi icon in the menu bar, or run `sudo wdutil info`. Since macOS 14.4 the old `airport` command only prints a deprecation notice, and scripts may see the SSID redacted unless Location Services allows it.

## Computer name

```sh
scutil --get ComputerName
sudo scutil --set ComputerName "MAC-NAME"
sudo scutil --set LocalHostName "MAC-NAME"
sudo scutil --set HostName "MAC-NAME"
```

`LocalHostName` is the Bonjour `.local` name: letters, numbers and hyphens only.

## System and hardware

```sh
sw_vers
system_profiler SPHardwareDataType
system_profiler SPSoftwareDataType
system_profiler SPPowerDataType
uptime
last reboot | head
```

`SPHardwareDataType` gives model, chip, memory and serial number. `SPPowerDataType` gives battery cycle count and condition.

## Software updates

```sh
softwareupdate -l
sudo softwareupdate -ia
sudo softwareupdate -ia --restart
softwareupdate --list-full-installers
```

`-i` installs, `-a` all available. On Apple silicon, installing as an admin may still ask for a user with a secure token (often the first account) <!-- verify -->.

## Disks

```sh
diskutil list
diskutil info /
diskutil apfs list
diskutil verifyVolume /
df -h
```

`verifyVolume` checks the file system while it's mounted. To repair the startup disk, use Disk Utility, First Aid in macOS Recovery.

## Power and sleep

```sh
pmset -g
pmset -g batt
pmset -g assertions
sudo pmset -a displaysleep 15 sleep 30
```

`assertions` shows which app is keeping the Mac awake. `-a` applies to all power sources (`-b` battery, `-c` charger).

## MDM and profiles

```sh
profiles status -type enrollment
sudo profiles list
sudo profiles show -type enrollment
sudo profiles renew -type enrollment
```

`status` says whether the Mac is MDM-enrolled and whether through Automated Device Enrollment (ADE, formerly DEP). `show -type enrollment` shows the ADE record from Apple. `renew` re-runs ADE enrollment and shows the enrollment prompt.

## FileVault and security

```sh
fdesetup status
sudo fdesetup list
csrutil status
spctl --status
```

`fdesetup list` shows which users can unlock FileVault. `csrutil` shows System Integrity Protection (change it only from Recovery). `spctl --status` shows whether Gatekeeper is on.

## Users

```sh
dscl . list /Users | grep -v '^_'
dscl . read /Users/username RealName UniqueID NFSHomeDirectory
dscl . read /Groups/admin GroupMembership
sysadminctl -secureTokenStatus username
```

Create a local admin (`-password -` prompts instead of putting the password in shell history), then add or remove admin rights:

```sh
sudo sysadminctl -addUser username -fullName "Full Name" -password - -admin
sudo dseditgroup -o edit -a username -t user admin
sudo dseditgroup -o edit -d username -t user admin
```

## Logs

```sh
log show --last 30m --style compact
log show --last 1h --predicate 'eventMessage CONTAINS[c] "error"'
log show --last 2h --predicate 'process == "mDNSResponder"'
sudo log collect --last 1h
```

`sudo` shows private fields that are otherwise `<private>`. `log collect` writes a `.logarchive` to the current folder to attach to a ticket; open it in Console.

## Spotlight and Time Machine

```sh
mdutil -s /
sudo mdutil -E /
tmutil status
tmutil latestbackup
```

`mdutil -E` erases and rebuilds the Spotlight index (search is slow until it finishes).
