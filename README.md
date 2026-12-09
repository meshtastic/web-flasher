[![Vercel](https://img.shields.io/static/v1?label=Powered%20by&message=Vercel&style=flat&logo=vercel&color=000000)](https://vercel.com?utm_source=meshtastic&utm_campaign=oss)
[![CLA assistant](https://cla-assistant.io/readme/badge/meshtastic/web-flasher)](https://cla-assistant.io/meshtastic/web-flasher)

# Meshtastic Web Flasher

## Introduction
Welcome to the Meshtastic Web Flasher - a user-friendly, robust tool designed for flashing Meshtastic devices. Leveraging the power of Nuxt/Vue and Tailwind CSS, this web application offers an easy-to-use interface for device flashing.

## Key Features
- **Espressif's esptool.js Integration**: Incorporates the official JavaScript port of Espressif's esptool for enhanced robustness and compatibility with newer Espressif silicon.
- **All-in-One Platform Support**: Designed to be a comprehensive solution, supporting a wide range of devices including nRF52 and Pico UF2.
- **Developer-Friendly Design**: Built with Nuxt/Vue, simplifying the development and maintenance process.
- **Built-in Serial Monitor**: The built-in Serial Monitor allows debugging and troubleshooting of issues encountered on Meshtastic devices via the native serial logging interface.

## Getting Started
To use the Meshtastic Web Flasher, simply visit [https://flasher.meshtastic.org](https://flasher.meshtastic.org). The website is designed to be intuitive and easy to navigate, allowing you to start flashing your devices right away.

## Contributing
Interested in contributing? Here's how you can get involved:

1. Clone this repository.
2. Make sure to install the dependencies:
```bash
pnpm install
```
3. Start the development server on `http://localhost:3000`:
```bash
pnpm run dev
```

Check out the full Nuxt [deployment documentation](https://nuxt.com/docs/getting-started/deployment#presets) for more information.

## Linux: serial port access denied

If Chromium reports `FILE_ERROR_ACCESS_DENIED` or cannot open a USB serial port:

1. Find the device path shown by the browser's port picker, and replace /dev/ttyUSB0 in the commands below with that path. Check its target owner and group with `ls -lL /dev/ttyUSB0` (the path may instead be under `/dev/ttyACM*` or `/dev/serial/by-id/`). Check your current groups with `id -nG`.
2. If the device belongs to a serial-access group, follow your distribution's guidance to add your account to that group. Common names include `dialout` and `uucp`; use the group shown for your device rather than assuming one. Log out of the desktop session and back in so the browser receives the updated membership.
3. If the default group permissions do not fit your setup, create a device-specific udev rule. First inspect the device attributes with `udevadm info --attribute-walk --name=/dev/ttyUSB0` (replace `/dev/ttyUSB0` with the same device path you identified in step 1) and use the exact vendor and product IDs for your adapter. For example, this rule matches the CP210x IDs reported in [issue #266](https://github.com/meshtastic/web-flasher/issues/266):

```udev
# /etc/udev/rules.d/71-meshtastic-serial.rules
SUBSYSTEM=="tty", ATTRS{idVendor}=="10c4", ATTRS{idProduct}=="ea60", TAG+="uaccess"
```

On systemd systems, name this rule file so it sorts before systemd's `73-seat-late.rules`, for example, `71-meshtastic-serial.rules`. This ordering lets systemd apply the uaccess ACL for the active local session. On systems using systemd-logind, the tag allows the active local session to access the device. See the systemd [device access documentation](https://www.freedesktop.org/software/systemd/man/latest/sd-login.html). To apply a new rule, run `sudo udevadm control --reload-rules && sudo udevadm trigger`, then unplug and reconnect the device. Replace the example IDs with those for your adapter; USB serial adapters do not all use the same IDs.

Avoid a broad `MODE="0666"` rule: it makes the serial device accessible to every local user. If your distribution does not use systemd-logind, follow its documentation for a narrowly scoped group-based udev rule instead.

## Feedback and Support
For bug reports, feature requests, or general queries, please open an issue in this repository. Your feedback helps us improve and evolve the Meshtastic Web Flasher.

Thank you for using and supporting the Meshtastic Web Flasher.

## Stats

![Alt](https://repobeats.axiom.co/api/embed/b5590d57a9c3443c86121c36ded22aeb28f709d2.svg "Repobeats analytics image")
