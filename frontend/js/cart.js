/* ============================================================
   NovaMart — cart.js
   Cart page: list items, change quantities, remove items,
   show server-computed totals. Cart lives in the database.
   ============================================================ */

'use strict';

let lastCart = null;

document.addEventListener('DOMContentLoaded', () => {
  if (!el('cartItems')) return; // not the cart page

  if (!requireAuth()) return;
  loadCart();
});

async function loadCart() {
  const itemsBox = el('cartItems');
  try {
    lastCart = await api('/cart/');
    renderCart(lastCart);
    setCartBadge(lastCart.total_quantity);
  } catch (e) {
    itemsBox.innerHTML = '<div class="empty-state"><h3>Could not load your cart</h3><p>' + escapeHtml(e.message) + '</p></div>';
  }
}

function renderCart(cart) {
  const itemsBox = el('cartItems');
  const emptyBox = el('cartEmpty');
  const layout = el('cartLayout');

  const items = cart.items || [];
  el('cartCountLine').textContent = items.length
    ? cart.total_quantity + ' item' + (cart.total_quantity === 1 ? '' : 's') + ' in your cart'
    : '';

  if (!items.length) {
    layout.classList.add('hidden');
    emptyBox.classList.remove('hidden');
    itemsBox.innerHTML = '';
    return;
  }

  emptyBox.classList.add('hidden');
  layout.classList.remove('hidden');

  itemsBox.innerHTML = items.map((item) => {
    const p = item.product || {};
    const img = p.image
      ? '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name || '') + '">'
      : '<div style="display:grid;place-items:center;height:100%;color:#94a3b8;font-weight:800">' + escapeHtml((p.name || '?').charAt(0)) + '</div>';
    const maxQty = Math.max(p.stock || 1, 1);
    return (
      '<div class="cart-item">' +
        '<a class="ci-media" href="product-details.html?id=' + p.id + '">' + img + '</a>' +
        '<div>' +
          '<a class="ci-name" href="product-details.html?id=' + p.id + '">' + escapeHtml(p.name) + '</a>' +
          '<p class="ci-unit">' + formatPrice(p.price) + ' each</p>' +
          '<div class="qty-stepper mt-1">' +
            '<button type="button" data-act="dec" data-id="' + item.id + '" data-q="' + item.quantity + '" aria-label="Decrease">' + icon('minus') + '</button>' +
            '<input type="number" min="1" max="' + maxQty + '" value="' + item.quantity + '" data-act="set" data-id="' + item.id + '" aria-label="Quantity">' +
            '<button type="button" data-act="inc" data-id="' + item.id + '" data-q="' + item.quantity + '" aria-label="Increase">' + icon('plus') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="ci-right">' +
          '<span class="ci-line">' + formatPrice(item.subtotal) + '</span>' +
          '<button class="icon-btn danger" data-act="remove" data-id="' + item.id + '" title="Remove" aria-label="Remove">' + icon('trash') + '</button>' +
        '</div>' +
      '</div>'
    );
  }).join('');

  el('sumSubtotal').textContent = formatPrice(cart.subtotal);
  el('sumTotal').textContent = formatPrice(cart.subtotal); // shipping is free
  el('checkoutBtn').classList.remove('hidden');

  // Wire all controls (event delegation via data-act attributes)
  itemsBox.querySelectorAll('button[data-act]').forEach((btn) => {
    const id = parseInt(btn.dataset.id, 10);
    const act = btn.dataset.act;
    const qty = parseInt(btn.dataset.q || '1', 10);
    btn.addEventListener('click', () => {
      if (act === 'remove') return removeItem(id);
      if (act === 'dec') return updateItem(id, qty - 1);
      if (act === 'inc') return updateItem(id, qty + 1);
    });
  });
  itemsBox.querySelectorAll('input[data-act="set"]').forEach((input) => {
    input.addEventListener('change', () => {
      updateItem(parseInt(input.dataset.id, 10), parseInt(input.value || '1', 10));
    });
  });
}

async function updateItem(itemId, quantity) {
  if (!Number.isFinite(quantity) || quantity < 1) {
    toast('Quantity must be at least 1 — use the trash button to remove.', 'info');
    return;
  }
  try {
    lastCart = await api('/cart/update/' + itemId + '/', { method: 'PUT', body: { quantity } });
    renderCart(lastCart);
    setCartBadge(lastCart.total_quantity);
  } catch (e) {
    toast(e.message, 'error');
    loadCart(); // resync with server state
  }
}

async function removeItem(itemId) {
  try {
    lastCart = await api('/cart/remove/' + itemId + '/', { method: 'DELETE' });
    renderCart(lastCart);
    setCartBadge(lastCart.total_quantity);
    toast('Item removed.');
  } catch (e) {
    toast(e.message, 'error');
  }
}
