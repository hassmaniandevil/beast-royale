# Beast Royale — signing status

## Apple
- Team: ACE UNIT LTD, team ID MASW2GZK55
- Bundle identifier: com.aceunit.beastroyale (registered on Apple's Developer portal)
- Provisioning profile: Beast Royale App Store Distribution (expires 2027-11-21).
- Release code signing configured manually for the iOS device SDK; Debug remains automatic.
- Exported `store/release/ios-testflight/App.ipa` with `testFlightInternalTestingOnly=true`. Xcode archive/export completed and the archive code signature passed verification.
- App Store Connect app record created via Xcode Organizer’s official distribution assistant, name Beast Royale, app ID 6844690621, bundle com.aceunit.beastroyale, SKU beast-royale-ios, English (UK). Version 3.1.0 build 1 uploaded 2026-12-08; Apple completed processing, marked VALID and READY_FOR_BETA_TESTING. Build-specific no-non-exempt-encryption declaration set after reviewing the offline game and platform-provided hashing. Build assigned to empty Beast Royale Internal group. No tester invitations sent.

## Android
- Application ID: com.aceunit.beastroyale; version name 3.1.0; version code 1.
- Dedicated upload key: private local folder `~/.android/beast-royale-signing/`, file `beast-royale-upload.p12`. The password is safely stored in the macOS Keychain under service "Beast Royale Android upload key", account com.aceunit.beastroyale. Do not copy private keys or passwords into the repository, message logs or chat; owner should securely back up the signing material through the organization's approved credential management process.
- Public certificate: `store/release/BeastRoyale-upload-cert.pem` (shareable).
- Signed AAB: `store/release/BeastRoyale-3.1.0-1-signed.aab`. JAR signature verified.
- Google Play Console app record/account access is required before first upload. Use Create app → Games → Free, default language English (UK), complete required developer declarations. Internal testing is the only authorized track. Verify existing package and upload key before attempting the upload; never reset an existing app's key without separate authorization.

## Next actions
1. Create/confirm app records through the official developer portals.
2. Upload the IPA using Xcode/Transporter after App Store Connect can resolve the bundle ID; check processing in TestFlight. Upload signed AAB to Google Play internal testing after account access is confirmed. Use app-specific draft/internal-only settings; do not publish to production.
3. Configure confirmed internal tester groups, review legal/privacy declarations and provide working support and privacy URLs. Do not invite people without confirmed recipients.

Signing artifacts and public certificate hashes are in store/release/. No credentials are stored there; the release folder is ignored by Git.
