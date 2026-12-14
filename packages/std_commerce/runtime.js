const std_commerce = (function () {
  var KEY = "arx_std_cart_v1";
  var items = [];
  var discountPct = 0;
  try { var raw = localStorage.getItem(KEY); if (raw) items = JSON.parse(raw) || []; } catch (_e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (_e) {} }
  function add(product, qty) {
    if (!product || !product.id) return items;
    var q = qty > 0 ? qty : 1;
    var found = items.find(function (i) { return i.id === product.id; });
    if (found) found.qty += q; else items.push(Object.assign({}, product, { qty: q }));
    save();
    return items;
  }
  function remove(id) { items = items.filter(function (i) { return i.id !== id; }); save(); return items; }
  function updateQty(id, qty) {
    if (qty <= 0) return remove(id);
    items.forEach(function (i) { if (i.id === id) i.qty = qty; });
    save();
    return items;
  }
  function clear() { items = []; discountPct = 0; save(); return items; }
  function applyCoupon(pct) { discountPct = Math.max(0, Math.min(90, Number(pct) || 0)); return discountPct; }
  function count() { return items.reduce(function (s, i) { return s + (i.qty || 1); }, 0); }
  function subtotal() { return items.reduce(function (s, i) { return s + (Number(i.price) || 0) * (i.qty || 1); }, 0); }
  function total() { return Number((subtotal() * (1 - discountPct / 100)).toFixed(2)); }
  function formatPrice(val, symbol) { return (symbol || "$") + Number(val || 0).toFixed(2); }
  function filter(list, opts) {
    var o = opts || {};
    var q = String(o.query || "").toLowerCase();
    return (list || []).filter(function (p) {
      if (o.category && o.category !== "All" && p.category !== o.category) return false;
      if (o.minPrice != null && Number(p.price) < o.minPrice) return false;
      if (o.maxPrice != null && Number(p.price) > o.maxPrice) return false;
      if (q && String(p.title || p.name || "").toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  return { getItems: function () { return items; }, add: add, remove: remove, updateQty: updateQty, clear: clear, applyCoupon: applyCoupon, count: count, subtotal: subtotal, total: total, formatPrice: formatPrice, filter: filter };
})();
