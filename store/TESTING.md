# Internal tester checklist

## Before uploading
- [ ] Confirm ACE UNIT LTD is the intended developer account and bundle ID is available, then register/create the iOS app in App Store Connect and Android app in Play Console.
- [ ] Confirm signing: Apple distribution certificate is installed, but an app-specific provisioning profile is not yet installed. Select the verified team and configure provisioning inside Xcode. Android requires the dedicated upload key or approved existing upload-key procedure. Do not share passwords or private keys in chat.
- [ ] Generate signed archive / AAB. **Do not distribute an unsigned debug/release artifact.**
- [ ] Confirm monitored support email; publish privacy and support pages, verify HTTPS URLs and accessibility, review declarations.
- [ ] Confirm developer identity, export compliance, agreements, age rating, content and data safety. Audio/art commercial usage and original asset rights must be verified by owner.
- [ ] Upload to TestFlight internal-only and Google Play internal testing, not production; configure chosen internal groups. No tester invitations until the owner confirms recipients.
- [ ] Test signed installs on physical iOS/Android hardware; verify upgrade/build numbering.
- [ ] Review store processing warnings, crash logs, and version/build identifiers.

## Test matrix
| Device / scenario | Expected |
|---|---|
| iPhone with Dynamic Island / Android tall phone | Native landscape, safe HUD and reachable controls |
| iPad 13-inch / Android tablet | No clipped panels or unusable touch targets |
| Airplane mode | Offline solo battle, maps, all assets and music |
| 16 beast selections, two arenas | Correct name, stats, animation, signature and sounds |
| Entry map | All 12 numbered pins, hot markers, selected entry spawns correctly |
| Combat | Move/turn, hold/release attack, signature, guard, combo, collision, object throw |
| Match outcome | Last survivor, final result, accurate earned coins/XP |
| Progression | Unlock, equip armour, select boost, relaunch and restore profile |
| App background/foreground, phone interruption | Input released, solo simulation pauses, audio restores after resume |
| Mute | No music or fight effects until sound turned back on |
| Performance | Stable frame rate and no thermal, memory or battery red flags during sustained use |

TestFlight internal testers must be added from authorized App Store Connect users. Google Play internal testers need access through the opted-in list/link. No invitation or upload has been performed yet.

Official references:
- [Apple internal testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers)
- [Apple build upload](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/)
- [Apple screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)
- [Apple privacy manifest](https://developer.apple.com/documentation/bundleresources/privacy-manifest-files)
- [Google internal testing](https://support.google.com/googleplay/android-developer/answer/9845334)
- [Google target SDK policy](https://support.google.com/googleplay/android-developer/answer/11926878)
- [Google preview assets](https://support.google.com/googleplay/android-developer/answer/9866151)
