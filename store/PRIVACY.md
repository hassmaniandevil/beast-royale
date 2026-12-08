# Privacy & data-safety worksheet — native 3.1.0 beta

Scope: the packaged offline iOS/Android app, not the separate online-capable website or future versions.

- App-controlled data: local game profile (XP, matches, wins, currency, unlocked beasts, cosmetics, boost inventory and mastery). No sign-up, names, e-mail, location, contacts, camera, microphone, ads, analytics or tracking integration. No app backend receives game profile data.
- Storage: WebView local storage. Data is retained on the device; device OS backups or restores may preserve it depending on device settings. Removing the app or clearing app data can erase local progress. No server-side account deletion is necessary.
- Third parties: Capacitor native wrapper and web dependencies. ElevenLabs material is packaged static audio; the app does not send audio requests or API credentials. Apple/Google may process beta tester feedback, platform diagnostic reports, downloads and device data under their own policies/settings; developers may receive feedback shared through the testing program.
- Permissions: Android's standard network permission is present in the Capacitor template; offline solo gameplay is not dependent on remote services. No dangerous runtime permissions are requested by the game.
- Draft store privacy questionnaire: no data collected by the app, no tracking, no data shared by the app; re-check against platform definitions and any SDK changes before submission.
- No account creation, ads, chat, paid purchases or restricted data.
- iOS app-level privacy manifest records no tracking or collection; Capacitor and Cordova supply their own manifests. Verify archive contains all manifest files.

Policy pages are built as static HTML, but must be reviewed for accuracy and published to the intended host prior to submitting the store listing. Confirm monitored support/privacy contact and legal publisher identification before upload. Do not invent an email address or submit draft declarations as final answers.
