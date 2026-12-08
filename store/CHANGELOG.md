# 3.1.1 — build 2

- Fix browser and native WebView double-tap zoom interrupting combat.
- Lock game viewport at 1×; iOS native scroll view prevents zoom while Android WebView disables built-in zoom.
- Preserve normal touch press/release, joystick multitouch and lobby/store scrolling.
- Regression check: 12 rapid actual emulated touch presses delivered 12 pointer downs and 12 pointer ups, zero cancels or stuck attack state; arena taps remained at 1×. The fixed iOS app launched on the iPhone simulator; Android debug build compiled.
