/* ============================================================
   NovaMart — main.js
   Shared core: API helper (JWT + auto-refresh), navbar/footer,
   cart badge, toasts and small utilities used by every page.
   ============================================================ */

'use strict';

/* ------------------------------------------------------------
   API base — works when Django serves the frontend (default),
   and auto-switches to the API origin when the frontend is
   opened from a dev server (Live Server :5500, :3000, file://).
   ------------------------------------------------------------ */
(function setApiBase() {
  if (window.API_BASE) return; // allow manual override before main.js loads
  const isDjangoOrigin = window.location.port === '8000';
  window.API_BASE = isDjangoOrigin ? '/api' : 'http://127.0.0.1:8000/api';
})();

const ACCESS_KEY = 'nm_access_token';
const REFRESH_KEY = 'nm_refresh_token';
const USER_KEY = 'nm_user';

/* ---------------- session helpers ---------------- */
function getAccessToken() { return localStorage.getItem(ACCESS_KEY); }
function getRefreshToken() { return localStorage.getItem(REFRESH_KEY); }

function getUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY)); }
  catch { return null; }
}

function saveSession(data) {
  if (data.access) localStorage.setItem(ACCESS_KEY, data.access);
  if (data.refresh) localStorage.setItem(REFRESH_KEY, data.refresh);
  if (data.user) localStorage.setItem(USER_KEY, JSON.stringify(data.user));
}

function clearSession() {
  [ACCESS_KEY, REFRESH_KEY, USER_KEY].forEach((k) => localStorage.removeItem(k));
}

function isLoggedIn() { return !!getAccessToken(); }

function isAdminUser() {
  const u = getUser();
  return !!(u && (u.role === 'admin' || u.is_superuser));
}

/* ---------------- API helper ---------------- */

/** Pull a readable message out of a DRF error payload. */
function extractError(data) {
  if (!data) return '';
  if (typeof data === 'string') return data;
  if (data.detail) return data.detail;
  if (Array.isArray(data.errors)) return data.errors.join(' ');
  for (const value of Object.values(data)) {
    if (Array.isArray(value)) return value.join(' ');
    if (typeof value === 'string') return value;
  }
  return '';
}

async function tryRefreshToken() {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  try {
    const res = await fetch(window.API_BASE + '/auth/token/refresh/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    localStorage.setItem(ACCESS_KEY, data.access);
    if (data.refresh) localStorage.setItem(REFRESH_KEY, data.refresh);
    return true;
  } catch {
    return false;
  }
}

/**
 * Main fetch wrapper.
 *   api('/products/')                        GET JSON
 *   api('/cart/add/', {method:'POST', body:{...}})
 *   api('/products/5/', {method:'PUT', formData: <FormData>})  (file upload)
 */
async function api(path, { method = 'GET', body = null, formData = null, retry = true } = {}) {
  const headers = {};
  const token = getAccessToken();
  if (token) headers.Authorization = 'Bearer ' + token;

  let payload;
  if (formData) {
    payload = formData; // browser sets the multipart boundary header
  } else if (body !== null && body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(window.API_BASE + path, { method, headers, body: payload });
  } catch {
    throw new Error('Cannot reach the server. Is the Django server running on port 8000?');
  }

  // Access token expired → refresh once, then retry the original request.
  if (res.status === 401 && retry && getRefreshToken()) {
    if (await tryRefreshToken()) {
      return api(path, { method, body, formData, retry: false });
    }
    clearSession();
    renderAuthArea();
    updateCartBadgeSilent();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(extractError(data) || 'Request failed (' + res.status + ')');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* ---------------- small utilities ---------------- */
function formatPrice(value) {
  const n = parseFloat(value) || 0;
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function el(id) { return document.getElementById(id); }

/** Star rating markup (simple: full star if rating >= i - 0.5). */
function starsHTML(rating) {
  const r = parseFloat(rating) || 0;
  let out = '';
  for (let i = 1; i <= 5; i += 1) {
    out += '<svg class="star' + (r >= i - 0.5 ? ' filled' : '') + '" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  }
  return '<span class="stars">' + out + '</span>';
}

/* ---------------- toast notifications ---------------- */
function toast(message, type = 'success') {
  const root = el('toast-root');
  if (!root) { console.log('[' + type + '] ' + message); return; }
  const node = document.createElement('div');
  node.className = 'toast toast-' + type;
  node.textContent = message;
  root.appendChild(node);
  setTimeout(() => {
    node.classList.add('out');
    setTimeout(() => node.remove(), 320);
  }, 2600);
}

/* ---------------- icons (inline SVG, stroke style) ---------------- */
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  chevron: '<polyline points="6 9 12 15 18 9"/>',
  box: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.83z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
  dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
};

function icon(name, stroke = 2) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + stroke
    + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
}

/* ---------------- navbar & footer (shared, JS-rendered) ---------------- */
function renderNavbar() {
  const root = el('navbar-root');
  if (!root) return;
  const page = document.body.dataset.page || '';

  const links = [
    ['index.html', 'Home', page === 'home'],
    ['products.html', 'Shop', page === 'products'],
    ['orders.html', 'My Orders', page === 'orders', 'auth-only'],
    ['admin.html', 'Admin', page === 'admin', 'admin-only'],
  ];
  const linksHTML = links.map(([href, label, active, scope]) => {
    const scopeClass = scope === 'admin-only' ? ' nav-admin-link' : scope === 'auth-only' ? ' nav-auth-link' : '';
    return '<a href="' + href + '" class="' + (active ? 'active' : '') + scopeClass + '">' + label + '</a>';
  }).join('');

  root.innerHTML =
    '<header class="navbar"><div class="container nav-inner">' +
      '<a href="index.html" class="brand"><span class="brand-mark">N</span>NovaMart</a>' +
      '<nav class="nav-links" id="navLinks">' + linksHTML + '</nav>' +
      '<div class="nav-actions">' +
        '<form class="nav-search" id="navSearchForm" action="products.html" method="get">' +
          '<input type="search" name="search" placeholder="Search products..." aria-label="Search products">' +
          '<button type="submit" aria-label="Search">' + icon('search') + '</button>' +
        '</form>' +
        '<a href="cart.html" class="cart-link" aria-label="Shopping cart">' + icon('cart') +
          '<span class="cart-badge hidden" id="cartBadge">0</span></a>' +
        '<div class="auth-area" id="authArea"></div>' +
        '<button class="hamburger" id="navToggle" aria-label="Menu">' + icon('menu') + '</button>' +
      '</div>' +
    '</div></header>';

  el('navToggle').addEventListener('click', () => {
    el('navLinks').classList.toggle('open');
  });

  renderAuthArea();
  refreshCartBadge();
}

function renderAuthArea() {
  const area = el('authArea');
  if (!area) return;
  const user = getUser();

  if (isLoggedIn() && user) {
    const initial = (user.name || 'U').trim().charAt(0).toUpperCase();
    area.innerHTML =
      '<a href="orders.html" class="nav-user"><span class="avatar">' + escapeHtml(initial) + '</span>'
      + escapeHtml((user.name || 'Account').split(' ')[0]) + '</a>' +
      '<button class="icon-btn" id="logoutBtn" title="Log out" aria-label="Log out">' + icon('logout') + '</button>';
    el('logoutBtn').addEventListener('click', logout);
  } else {
    area.innerHTML =
      '<a href="login.html" class="btn btn-ghost btn-sm">Log in</a>' +
      '<a href="register.html" class="btn btn-primary btn-sm">Sign up</a>';
  }
}

function renderFooter() {
  const root = el('footer-root');
  if (!root) return;
  root.innerHTML =
    '<footer class="footer"><div class="container">' +
      '<div class="footer-grid">' +
        '<div>' +
          '<a href="index.html" class="brand"><span class="brand-mark">N</span>NovaMart</a>' +
          '<p class="footer-tagline">A modern e-commerce demo built with Django REST Framework and vanilla JavaScript — the CodeAlpha Full-Stack Internship Task 1.</p>' +
        '</div>' +
        '<div><h4>Shop</h4><ul class="footer-links">' +
          '<li><a href="products.html">All products</a></li>' +
          '<li><a href="products.html?sort=rating">Top rated</a></li>' +
          '<li><a href="products.html?sort=newest">New arrivals</a></li>' +
          '<li><a href="cart.html">Your cart</a></li>' +
        '</ul></div>' +
        '<div><h4>Account</h4><ul class="footer-links">' +
          '<li><a href="login.html">Log in</a></li>' +
          '<li><a href="register.html">Create account</a></li>' +
          '<li><a href="orders.html">Order history</a></li>' +
          '<li><a href="admin.html">Admin panel</a></li>' +
        '</ul></div>' +
        '<div><h4>About</h4><ul class="footer-contact">' +
          '<li>' + icon('check') + 'Cash on Delivery available everywhere</li>' +
          '<li>' + icon('check') + 'Free shipping on every order</li>' +
          '<li>' + icon('check') + '7-day easy returns</li>' +
        '</ul></div>' +
      '</div>' +
      '<div class="footer-bottom">' +
        '<span>&copy; ' + new Date().getFullYear() + ' NovaMart &mdash; CodeAlpha project. For learning &amp; demo use.</span>' +
        '<span class="cod-note">' + icon('dollar') + 'Pay with Cash on Delivery</span>' +
      '</div>' +
    '</div></footer>';
}

/* ---------------- auth actions ---------------- */
async function logout() {
  try {
    await api('/auth/logout/', { method: 'POST', body: { refresh: getRefreshToken() } });
  } catch { /* token may already be invalid — clear locally regardless */ }
  clearSession();
  toast('You have been logged out.', 'info');
  setTimeout(() => { window.location.href = 'index.html'; }, 500);
}

/** Redirect to login when a protected page is opened without a session. */
function requireAuth() {
  if (isLoggedIn()) return true;
  const current = window.location.pathname.split('/').pop() || 'index.html';
  toast('Please log in to continue.', 'info');
  setTimeout(() => {
    window.location.href = 'login.html?next=' + encodeURIComponent(current + window.location.search);
  }, 600);
  return false;
}

/* ---------------- cart badge ---------------- */
function setCartBadge(count) {
  const badge = el('cartBadge');
  if (!badge) return;
  const n = Number(count) || 0;
  badge.textContent = n > 99 ? '99+' : String(n);
  badge.classList.toggle('hidden', n === 0);
}

async function refreshCartBadge() {
  if (!isLoggedIn()) { setCartBadge(0); return; }
  try {
    const cart = await api('/cart/');
    setCartBadge(cart.total_quantity);
  } catch { /* server offline or token issue — leave the badge as is */ }
}

function updateCartBadgeSilent() { setCartBadge(isLoggedIn() ? 0 : 0); }

/* ---------------- shared cart actions ---------------- */
async function addToCart(productId, quantity = 1) {
  if (!isLoggedIn()) {
    toast('Please log in to start a cart.', 'info');
    const current = window.location.pathname.split('/').pop() || 'index.html';
    setTimeout(() => {
      window.location.href = 'login.html?next=' + encodeURIComponent(current + window.location.search);
    }, 700);
    return;
  }
  try {
    const cart = await api('/cart/add/', {
      method: 'POST',
      body: { product_id: productId, quantity },
    });
    setCartBadge(cart.total_quantity);
    toast('Added to cart.');
  } catch (e) {
    toast(e.message, 'error');
  }
}

/* ---------------- product card template (shared) ---------------- */
function productCardHTML(p) {
  const image = p.image
    ? '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '" loading="lazy">'
    : '<div style="display:grid;place-items:center;height:100%;color:#94a3b8;font-weight:800">' + escapeHtml((p.name || '?').charAt(0)) + '</div>';
  const outOfStock = !p.in_stock;
  return (
    '<article class="product-card">' +
      '<a class="pc-media" href="product-details.html?id=' + p.id + '" aria-label="' + escapeHtml(p.name) + '">' + image + '</a>' +
      '<div class="pc-body">' +
        '<p class="pc-cat">' + escapeHtml(p.category_name || 'General') + '</p>' +
        '<a class="pc-name" href="product-details.html?id=' + p.id + '">' + escapeHtml(p.name) + '</a>' +
        '<div class="pc-row">' +
          '<span class="pc-price">' + formatPrice(p.price) + '</span>' +
          '<span class="pc-rating">' + starsHTML(p.rating) + '</span>' +
        '</div>' +
        '<div class="pc-actions">' +
          '<button class="btn btn-primary btn-sm btn-block" onclick="addToCart(' + p.id + ')"' +
            (outOfStock ? ' disabled' : '') + '>' +
            (outOfStock ? 'Out of stock' : icon('cart') + ' Add to cart') +
          '</button>' +
        '</div>' +
      '</div>' +
    '</article>'
  );
}

/* ---------------- global boot ---------------- */
document.addEventListener('DOMContentLoaded', () => {
  renderNavbar();
  renderFooter();
});
