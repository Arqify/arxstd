# std_commerce v1.4.0

Full client-side e-commerce store state for ARX with `localStorage` persistence, coupons, and live catalog filtering.

## Install
```bash
std add std_commerce
```

## Usage
```arx
std_commerce.add({ id: "lamp-1", title: "Botanical Lamp", price: 120 }, 1)
std_commerce.applyCoupon(15)
std("Total:", std_commerce.formatPrice(std_commerce.total(), "$"))
```
