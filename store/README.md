# Beast Royale — release candidate 3.1.0 (build 1)

This folder contains signed internal-testing artifacts and release preparation, not a published release. iOS build 1 has been uploaded and assigned to an internal TestFlight group; Android upload remains pending.

## Artifacts
- `release/ios-testflight/App.ipa` — signed and exported for TestFlight internal testing only. Apple code signature verified. Uploaded on 2026-12-08 as TestFlight internal-only build 1.
- `release/BeastRoyale-3.1.0-1-signed.aab` — dedicated Beast Royale upload-key-signed Android App Bundle. Java archive signature verified.
- `release/BeastRoyale-3.1.0-1-signed.xcarchive` — signed Xcode device archive.
- `release/BeastRoyale-3.1.0-1-unsigned.xcarchive` — iOS device archive. Open in Xcode; regenerate with distribution signing after registering the bundle ID and configuring a provisioning profile. It cannot be uploaded or installed in its present unsigned state.
- `release/BeastRoyale-3.1.0-1-unsigned.aab` — Android release app bundle. Sign using the authorized Beast Royale upload key, or rebuild with the environment variables below. It cannot be uploaded unsigned.
- `assets/ios/iphone/01-roster.png` and `assets/ios/ipad/01-roster.png` — actual simulator screenshots sized 2622×1206 and 2752×2064.
- `assets/google-play/screenshots/` — actual emulator screenshots.
- `assets/google-play/icon-512.png`, `feature-1024x500.png` — listing artwork.
- `LISTING.md`, `PRIVACY.md`, `RATINGS.md`, `TESTING.md` — draft store fields, disclosures and QA matrix.
- `../client/assets/privacy/index.html`, `../client/assets/support/index.html` — prepared policy/support pages; **not published**. Confirm developer contact before publishing.

## Build instructions
Use Node 22+ with the committed lockfile and run `npm ci`, `npm run mobile:sync`. Capacitor 8.6.3 is pinned. Both app wrappers bundle the game and assets; neither needs a hosted backend.

**iOS:** Use Xcode with the verified ACE UNIT LTD team and `com.aceunit.beastroyale`. Create/confirm the explicit App ID and app record; configure the app-specific distribution provisioning profile. Archive for a generic iOS device using Release, then distribute from Organizer with TestFlight Internal Only. Do not submit to App Review or invite testers unless authorized.

**Android:** Set the four environment variables using the team's secure signing procedure: `BR_ANDROID_KEYSTORE`, `BR_ANDROID_STORE_PASSWORD`, `BR_ANDROID_KEY_ALIAS`, `BR_ANDROID_KEY_PASSWORD`. Do not commit the keystore, passwords or secrets. Build with `cd android && ./gradlew bundleRelease` (Java 21, Android SDK 36). Confirm release signature before uploading to the internal testing track, and enable Play App Signing with the approved key procedure. Do not release to production.

## Current status
- Code signing: ACE UNIT LTD app identifier registered as com.aceunit.beastroyale; new Beast Royale App Store Distribution provisioning profile was created and installed (expires 2027-11-21). Existing distribution certificate used, no additional certificate issued. A dedicated Android upload key was generated locally; its password is in the macOS Keychain and no credentials are committed.
- Production dependency audit: 0 findings after upgrades; development dependency and device/security reviews are still part of release QA.
- Both signed release builds succeeded; 117 sound/music files and two illustrated entry maps present in both. Android targets API 36. iOS app and SDK privacy manifests present. All 40 game regression tests passed.
- App Store Connect app record 6844690621 exists; signed iOS build 1 uploaded, processed, and attached to empty internal group. No testers invited or production release made. Google Play registration/access, privacy/support URL publication and owner-confirmed final store disclosures remain pending.
