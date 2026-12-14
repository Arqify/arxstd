# std_lucide v1.4.0

Use **any of the 1,500+ Lucide icons** by name OR load custom local `.svg` icons from `assets/icons/` with built-in XSS sanitization.

## Install
```bash
std add std_lucide
```

## Usage
```arx
<!-- Any Lucide icon name from lucide.dev -->
<span data-lucide="arrow-up-right" data-size="18"></span>
<span data-lucide="shopping-bag" data-size="20"></span>
<span data-lucide="sparkles" data-size="18"></span>
```

## Offline Local SVG Icons
Drop any `.svg` into `assets/icons/` and load it safely:
```arx
std_lucide.loadLocal(".brand-logo", "/assets/icons/logo.svg")
```
