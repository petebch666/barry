# App icon sources

Barry's icon: three friends (dots) converging on the meeting point (pin), purple
`#8B5CF6` on a black gradient. The PNGs in `assets/` are rendered from these
SVGs at the sizes Expo expects:

| SVG | PNG | Size |
|---|---|---|
| `full.svg` | `icon.png` (opaque, no alpha: an App Store rule) | 1024 |
| `full.svg` | `favicon.png` | 48 |
| `android-foreground.svg` | `android-icon-foreground.png` (artwork inside the adaptive-icon safe circle; background colour in app.json) | 512 |
| `android-monochrome.svg` | `android-icon-monochrome.png` (white on transparent, Android 13+ themed icons) | 432 |
| `notification.svg` | `notification-icon.png` (white on transparent, Android notifications) | 96 |

`background.svg`, `friends.svg` and `meeting-point.svg` are the separate layers
for an iOS 26 layered icon: in Icon Composer, set the background as the Fill
(gradient `#1C1C1E` to `#000000`) and add the other two as groups, the pin on top.
