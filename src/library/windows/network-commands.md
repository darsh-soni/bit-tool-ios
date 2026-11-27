---
title: Network troubleshooting commands
pack: Windows
tags: [ipconfig, nslookup, Resolve-DnsName, Test-NetConnection, tracert, netstat, netsh]
---

Commands run in Command Prompt or PowerShell. "Admin" means an elevated prompt.

## IP configuration

```bat
ipconfig /all
ipconfig /release
ipconfig /renew
ipconfig /flushdns
ipconfig /displaydns
ipconfig /registerdns
```

PowerShell view of the same, including gateway and DNS servers:

```powershell
Get-NetIPConfiguration
Get-NetAdapter | Format-Table Name, Status, LinkSpeed, MacAddress
```

An address in `169.254.0.0/16` (APIPA) means the PC got no DHCP answer.

Is the network Public or Private (affects firewall rules)?

```powershell
Get-NetConnectionProfile
Set-NetConnectionProfile -InterfaceAlias "Ethernet" -NetworkCategory Private
```

## Reachability

```bat
ping -n 10 192.0.2.1
ping -t 192.0.2.1
ping -4 example.com
ping -f -l 1472 192.0.2.1
```

`-t` runs until Ctrl + C. `-f -l 1472` sends a 1500-byte packet that may not be fragmented (1472 data + 28 header bytes): if it fails, the path MTU is smaller than 1500.

```bat
tracert -d example.com
pathping -n example.com
```

`-d` / `-n` skip reverse DNS so they run faster. `pathping` takes a few minutes and shows loss per hop.

## Ports

```powershell
Test-NetConnection example.com -Port 443
Test-NetConnection example.com -TraceRoute
Test-NetConnection example.com -Port 3389 -InformationLevel Detailed
```

`tnc` is a short alias for `Test-NetConnection`.

## DNS

```bat
nslookup example.com
nslookup -type=mx example.com
nslookup example.com 1.1.1.1
```

```powershell
Resolve-DnsName example.com -Type MX
Resolve-DnsName example.com -Server 1.1.1.1 -DnsOnly
Clear-DnsClientCache
```

`-DnsOnly` skips the hosts file and LLMNR/NetBIOS, so you see what DNS itself answers.

## Connections and listening ports

```bat
netstat -ano
netstat -ano | findstr :443
tasklist /fi "PID eq 1234"
```

Admin: `netstat -abno` also shows the program name. PowerShell:

```powershell
Get-NetTCPConnection -State Listen | Sort-Object LocalPort
Get-Process -Id (Get-NetTCPConnection -LocalPort 443).OwningProcess
```

## ARP and routes

```bat
arp -a
arp -d *
route print
route add 198.51.100.0 mask 255.255.255.0 192.0.2.1
```

`arp -d *` and `route add` need admin. Add `-p` to `route add` to keep the route after a reboot.

```powershell
Get-NetNeighbor -AddressFamily IPv4
Get-NetRoute -AddressFamily IPv4
```

## Wi-Fi (netsh wlan)

```bat
netsh wlan show interfaces
netsh wlan show profiles
netsh wlan show drivers
netsh wlan show wlanreport
```

`show interfaces` gives SSID, BSSID, channel, band, signal and link rate. `show wlanreport` (admin) writes an HTML report to `C:\ProgramData\Microsoft\Windows\WlanReport\wlan-report-latest.html`.

`netsh wlan show profile name="SSID" key=clear` shows the saved Wi-Fi key in plain text. Treat the output as a secret.

## Static address

```bat
netsh interface ip set address "Ethernet" static 192.0.2.50 255.255.255.0 192.0.2.1
netsh interface ip set dns "Ethernet" static 192.0.2.10
netsh interface ip set address "Ethernet" dhcp
netsh interface ip set dns "Ethernet" dhcp
```

## Reset the network stack

Admin, then restart the PC:

```bat
netsh winsock reset
netsh int ip reset
```

## Domain and time

```bat
nltest /dsgetdc:example.com
w32tm /query /status
w32tm /resync
gpresult /r
gpupdate /force
```

```powershell
Test-ComputerSecureChannel -Verbose
```
