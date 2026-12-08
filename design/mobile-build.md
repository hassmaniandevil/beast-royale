# Beast Royale 3.1 — native editions

Both native apps use the same TypeScript game engine and bundle the complete local game (16 beasts, two arenas, maps, artwork, and all 117 ElevenLabs MP3s). No network or API key is required for solo play. Mobile releases deliberately omit the room-code form until a public realtime match server exists. App progression remains device-local; the current store uses earned game currency, not real payment transactions.

- App ID / Android application ID: `com.aceunit.beastroyale` (confirm ownership before store upload).
- Version: 3.1.0; build 1.
- Capacitor 8.6.3 pinned in package-lock.json. Native landscape orientation, safe-area-aware UI, immersive system bars on Android, scene-based iOS lifecycle and background pause.
- Android SDK 36; Java 21; iOS minimum deployment 15 (Capacitor).
- Original Ironback icon and matching launch screen, regenerated with `python3 tools/mobile/branding.py`.

## Update both apps

`npm install`, then `npm run mobile:sync`. Use `npm run mobile:ios` or `npm run mobile:android` to sync and open the IDEs. All runtime assets are copied locally; JavaScript source maps are removed from the app bundle.

### Android debug

From `android/` use `./gradlew assembleDebug` with Android SDK 36 and Java 21 configured. Output: `android/app/build/outputs/apk/debug/app-debug.apk`. This is a local test APK, not a signed Play release.

### iOS debug

Open `ios/App/App.xcodeproj` in Xcode and select a simulator. Build and run the App target. For a physical device, select the appropriate development team and provisioning in Xcode first.

## Remaining before store release

- Test on real iOS and Android hardware, including battery/performance, audio interruptions, backgrounding, touch/gesture behavior and persistence.
- Validate production dependencies and SDK requirements, review privacy declarations, age rating and platform-specific store policies.
- Confirm developer accounts, bundle identifier availability and signing identities. Release archive/AAB, assets, metadata, and privacy/support pages are prepared in store/. Signing, publication, and testing-track upload remain pending.
- Public multiplayer requires a deployed, secured real-time server; accounts and purchases need an explicit design before enabling real money. The app does not include IAP or paid microtransactions.
