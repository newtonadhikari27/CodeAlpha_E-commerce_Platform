/* ============================================================
   NovaMart — orders.js
   Account page: profile editing + order history with status
   timeline (Pending -> Confirmed -> Shipped -> Delivered).
   ============================================================ */

'use strict';

const STATUS_FLOW = ['Pending', 'Confirmed', 'Shipped', 'Delivered'];
const TIMELINE_LABELS = ['Order placed', 'Confirmed', 'Shipped', 'Delivered'];

document.addEventListener('DOMContentLoaded', () => {
  if (!el('ordersList')) return; // not the account page

  if (!requireAuth()) return;

  fillProfile();
  el('profileForm').addEventListener('submit', saveProfile);
  el('refreshOrders').addEventListener('click', loadOrders);

  loadOrders();
});

/* ---------------- profile ---------------- */
function fillProfile() {
  const user = getUser() || {};
  el('avatarText').textContent = (user.name || 'U').charAt(0).toUpperCase();
  el('userName').textContent = user.name || '';
  el('userEmail').textContent = user.email || '';
  el('userRole').textContent = user.is_superuser || user.role === 'admin' ? 'admin' : (user.role || 'customer');
  el('pName').value = user.name || '';
  el('pPhone').value = user.phone || '';
  el('pAddress').value = user.address || '';
}

async function saveProfile(event) {
  event.preventDefault();
  hideProfileError();

  try {
    const updated = await api('/auth/profile/', {
      method: 'PUT',
      body: {
        name: el('pName').value.trim(),
        phone: el('pPhone').value.trim(),
        address: el('pAddress').value.trim(),
      },
    });
    // keep the stored session in sync with the new profile
    const user = getUser() || {};
    saveSession({ user: { ...user, ...updated } });
    fillProfile();
    renderAuthArea();
    toast('Profile saved.');
  } catch (err) {
    showProfileError(escapeHtml(err.message));
  }
}

function showProfileError(html) {
  const box = el('profileError');
  box.innerHTML = html;
  box.classList.add('show');
}
function hideProfileError() {
  const box = el('profileError');
  box.classList.remove('show');
  box.innerHTML = '';
}

/* ---------------- orders ---------------- */
async function loadOrders() {
  const list = el('ordersList');
  try {
    const data = await api('/orders/?page_size=60');
    const orders = data.results || data;
    if (!orders.length) {
      list.innerHTML =
        '<div class="empty-state">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>' +
          '<h3>No orders yet</h3>' +
          '<p>When you place an order it will show up here with live status tracking.</p>' +
          '<a href="products.html" class="btn btn-primary">Start shopping</a>' +
        '</div>';
      return;
    }
    list.innerHTML = orders.map(orderCardHTML).join('');

    // expand/collapse
    list.querySelectorAll('.order-head').forEach((head) => {
      head.addEventListener('click', () => {
        head.parentElement.classList.toggle('open');
      });
    });
  } catch (err) {
    list.innerHTML = '<div class="empty-state"><h3>Could not load orders</h3><p>' + escapeHtml(err.message) + '</p></div>';
  }
}

function statusBadge(status) {
  return '<span class="status-badge st-' + String(status).toLowerCase() + '">' + escapeHtml(status) + '</span>';
}

function timelineHTML(order) {
  if (order.order_status === 'Cancelled') {
    return '<div class="cancelled-note">This order was cancelled. Contact support if this was not you.</div>';
  }
  const currentIdx = STATUS_FLOW.indexOf(order.order_status);
  return '<div class="timeline">' + STATUS_FLOW.map((status, i) => {
    const done = i < currentIdx || i === currentIdx;
    return '<div class="tl-step ' + (done ? 'done' : '') + (i === currentIdx ? ' current' : '') + '">' +
      '<div class="tl-dot"></div>' +
      '<div class="tl-label">' + TIMELINE_LABELS[i] + '</div>' +
      '</div>';
  }).join('') + '</div>';
}

function orderCardHTML(order) {
  const items = order.items || [];
  const date = new Date(order.created_at).toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });

  return (
    '<article class="order-card">' +
      '<header class="order-head">' +
        '<div><div class="oid">' + escapeHtml(order.unique_order_id) + '</div>' +
        '<div class="odate">' + date + '</div></div>' +
        '<div class="order-head-right">' +
          statusBadge(order.order_status) +
          '<span class="ototal">' + formatPrice(order.total_amount) + '</span>' +
          '<span class="order-chevron">' + icon('chevron') + '</span>' +
        '</div>' +
      '</header>' +
      '<div class="order-body">' +
        '<div class="order-meta-line">' +
          '<span>Payment: <strong>' + escapeHtml(order.payment_method) + ' (' + escapeHtml(order.payment_status) + ')</strong></span>' +
          '<span>Ship to: <strong>' + escapeHtml(order.shipping_name) + '</strong>, ' + escapeHtml(order.shipping_address) + '</span>' +
          '<span>Phone: <strong>' + escapeHtml(order.phone) + '</strong></span>' +
        '</div>' +
        '<div class="order-items">' +
          items.map((item) => (
            '<div class="oitem">' +
              (item.product_image ? '<img src="' + escapeHtml(item.product_image) + '" alt="">' : '') +
              '<div class="oi-name">' + escapeHtml(item.product_name) +
                '<div class="oi-meta">' + formatPrice(item.price) + ' &times; ' + item.quantity + '</div>' +
              '</div>' +
              '<span class="oi-sub">' + formatPrice(item.subtotal) + '</span>' +
            '</div>'
          )).join('') +
        '</div>' +
        timelineHTML(order) +
      '</div>' +
    '</article>'
  );
}
