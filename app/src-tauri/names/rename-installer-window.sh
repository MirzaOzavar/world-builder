#!/bin/sh
# Gives the window of the macOS installer (.dmg) the name that is shown. Tauri always
# uses `productName` for it.
set -eu
image=$1
work=$(mktemp -d)
hdiutil convert "$image" -format UDRW -o "$work/open.dmg" -quiet
hdiutil attach "$work/open.dmg" -nobrowse -noautoopen -mountpoint "$work/window" -quiet
diskutil rename "$work/window" "Eä the World Builder"
hdiutil detach "$work/window" -quiet || { sleep 3; hdiutil detach "$work/window" -force -quiet; }
hdiutil convert "$work/open.dmg" -format UDZO -o "$work/done.dmg" -quiet
mv "$work/done.dmg" "$image"
rm -r "$work"
