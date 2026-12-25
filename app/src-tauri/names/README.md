# The name of the application

The user sees **Eä the World Builder**. Up to version 0.18.0 it was World Builder, and that is still the `productName`
in `tauri.conf.json`: the install folder on Windows, its entry in the registry and the `.app` on macOS are called so.
If they changed, an update would leave the earlier application beside the new one. For the same reason `identifier`, the
program file and the entry in the password store (`google.rs`) stay as they are; the user's data depends on them.

The name that is shown comes from these places:

- `installer.nsh`: shortcuts, the list of installed programs and the title of the installer on Windows.
- `English.nsh`: the texts of the installer. They are a copy of Tauri's; compare them when Tauri is updated.
- `InfoPlist.strings`: Finder, Dock and menu bar on macOS. It works only while `CFBundleDisplayName` is the name of the
  `.app`, and with `LSHasLocalizedDisplayName` in `../Info.plist`.
- `../build.rs`: the description of the program file on Windows.
- `rename-installer-window.sh`: the title of the window in which the user drags the application on macOS.
- the window's title in `../tauri.conf.json`, `NAME` in `../src/main.rs`, and `../../src/texts.ts`.
