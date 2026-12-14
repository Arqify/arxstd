# std_font v1.4.0

Load any Google Font OR 100% offline local `.woff2` / `.ttf` / `.otf` font from `assets/fonts/`.

## Install
```bash
std add std_font
```

## Offline Local Font
```arx
std_font.loadLocal("BrandSans", "/assets/fonts/BrandSans.woff2", "400 700")
std_font.apply("BrandSans", "sans")
```

## Google Font
```arx
std_font.load("Space Grotesk", [400, 500, 600, 700])
std_font.apply("Space Grotesk", "display")
```
