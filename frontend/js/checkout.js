/* ============================================================
   NovaMart — checkout.js
   Shipping form + order summary; posts to /api/orders/create/.
   The server recomputes the total and validates stock inside a
   database transaction — frontend values are never trusted.
   ============================================================ */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  if (!el('checkoutForm')) return; // not the checkout page

  if (!requireAuth()) return;

  const user = getUser() || {};
  el('cName').value = user.name || '';
  el('cEmail').value = user.email || '';
  el('cPhone').value = user.phone || '';
  el('cAddress').value = user.address || '';

  loadCheckoutSummary();

  el('checkoutForm').addEventListener('submit', placeOrder);
});

async function loadCheckoutSummary() {
  const box = el('summaryItems');
  try {
    const cart = await api('/cart/');
    const items = cart.items || [];

    if (!items.length) {
      box.innerHTML = '<p class="muted">Your cart is empty.</p>';
      el('placeOrderBtn').disabled = true;
      el('coSubtotal').textContent = formatPrice(0);
      el('coTotal').textContent = formatPrice(0);
      return;
    }

    box.innerHTML = items.map((item) => {
      const p = item.product || {};
      const img = p.image
        ? '<img src="' + escapeHtml(p.image) + '" alt="">'
        : '<div style="width:44px;height:44px;border-radius:8px;background:var(--bg)"></div>';
      return '<div class="mini-item">' + img +
        '<span class="mi-name">' + escapeHtml(p.name) + '</span>' +
        '<span class="mi-qty">&times; ' + item.quantity + '</span>' +
        '<span style="font-weight:700">' + formatPrice(item.subtotal) + '</span>' +
        '</div>';
    }).join('');

    el('coSubtotal').textContent = formatPrice(cart.subtotal);
    el('coTotal').textContent = formatPrice(cart.subtotal); // shipping free
  } catch (e) {
    box.innerHTML = '<p class="muted">' + escapeHtml(e.message) + '</p>';
  }
}

async function placeOrder(event) {
  event.preventDefault();
  hideCheckoutError();

  const payload = {
    shipping_name: el('cName').value.trim(),
    shipping_email: el('cEmail').value.trim(),
    phone: el('cPhone').value.trim(),
    shipping_address: el('cAddress').value.trim(),
    payment_method: 'COD',
  };

  // Client-side validation (the API validates again anyway)
  const missing = Object.entries(payload)
    .filter(([, v]) => !v)
    .map(([k]) => k.replace('shipping_', '').replace('_', ' '));
  if (missing.length) {
    showCheckoutError('Please fill in: ' + missing.join(', ') + '.');
    return;
  }

  const btn = el('placeOrderBtn');
  btn.disabled = true;
  btn.textContent = 'Placing order...';

  try {
    const order = await api('/orders/create/', { method: 'POST', body: payload });

    // Success → hide the form, show the confirmation panel.
    el('checkoutContent').classList.add('hidden');
    el('successPanel').classList.remove('hidden');
    el('orderIdText').textContent = order.unique_order_id;
    setCartBadge(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    let html = escapeHtml(err.message);
    if (err.data && Array.isArray(err.data.errors)) {
      html = escapeHtml(err.data.detail || 'Order failed:') + '<ul>' +
        err.data.errors.map((x) => '<li>' + escapeHtml(x) + '</li>').join('') + '</ul>';
    }
    showCheckoutError(html);
    btn.disabled = false;
    btn.textContent = 'Place order';
    loadCheckoutSummary(); // refresh in case stock changed
  }
}

function showCheckoutError(html) {
  const box = el('checkoutError');
  box.innerHTML = html;
  box.classList.add('show');
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function hideCheckoutError() {
  const box = el('checkoutError');
  box.classList.remove('show');
  box.innerHTML = '';
}
