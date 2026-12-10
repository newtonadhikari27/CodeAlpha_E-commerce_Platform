/* ============================================================
   NovaMart — products.js
   Home page (featured / new arrivals / categories),
   Shop page (search, filters, sorting, pagination) and
   Product details page (qty selector, related products).
   ============================================================ */

'use strict';

const CATEGORY_COLORS = ['#4f46e5', '#ec4899', '#f59e0b', '#8b5cf6', '#14b8a6', '#0ea5e9', '#f97316', '#6366f1'];

const SORT_MAP = {
  'newest': '-created_at',
  'price-asc': 'price',
  'price-desc': '-price',
  'rating': '-rating',
  'name': 'name',
};

/* ==================== HOME PAGE ==================== */
async function initHome() {
  loadHomeCategories();
  loadFeatured();
  loadNewArrivals();
}

async function loadHomeCategories() {
  const grid = el('categoryGrid');
  try {
    const categories = await api('/categories/');
    grid.innerHTML = categories.map((c, i) => (
      '<a class="category-card" href="products.html?category=' + c.id + '">' +
        '<span class="cat-dot" style="background:' + CATEGORY_COLORS[i % CATEGORY_COLORS.length] + '"></span>' +
        '<h3>' + escapeHtml(c.name) + '</h3>' +
        '<span>' + c.product_count + ' product' + (c.product_count === 1 ? '' : 's') + '</span>' +
      '</a>'
    )).join('');
  } catch (e) {
    grid.innerHTML = '<div class="loading-block">' + escapeHtml(e.message) + '</div>';
  }
}

async function loadFeatured() {
  const grid = el('featuredGrid');
  try {
    const data = await api('/products/?featured=true&ordering=-rating&page_size=8');
    grid.innerHTML = data.results.length
      ? data.results.map(productCardHTML).join('')
      : emptyStateHTML('No featured products yet.');
  } catch (e) {
    grid.innerHTML = '<div class="loading-block">' + escapeHtml(e.message) + '</div>';
  }
}

async function loadNewArrivals() {
  const grid = el('newGrid');
  try {
    const data = await api('/products/?ordering=-created_at&page_size=4');
    grid.innerHTML = data.results.map(productCardHTML).join('');
  } catch (e) {
    grid.innerHTML = '<div class="loading-block">' + escapeHtml(e.message) + '</div>';
  }
}

function emptyStateHTML(message) {
  return '<div class="empty-state" style="grid-column:1/-1">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>' +
    '</svg><h3>Nothing found</h3><p>' + escapeHtml(message) + '</p></div>';
}

/* ==================== SHOP PAGE ==================== */
const shopState = { search: '', category: '', sort: 'newest', page: 1 };

function syncShopFromURL() {
  shopState.search = getQueryParam('search') || '';
  shopState.category = getQueryParam('category') || '';
  const sortParam = getQueryParam('sort');
  shopState.sort = SORT_MAP[sortParam] ? sortParam : 'newest';
  shopState.page = Math.max(1, parseInt(getQueryParam('page') || '1', 10) || 1);
}

function pushShopURL() {
  const params = new URLSearchParams();
  if (shopState.search) params.set('search', shopState.search);
  if (shopState.category) params.set('category', shopState.category);
  if (shopState.sort && shopState.sort !== 'newest') params.set('sort', shopState.sort);
  if (shopState.page > 1) params.set('page', String(shopState.page));
  const qs = params.toString();
  history.replaceState(null, '', 'products.html' + (qs ? '?' + qs : ''));
}

async function initShop() {
  syncShopFromURL();
  el('shopSearchInput').value = shopState.search;
  el('sortSelect').value = shopState.sort;

  el('shopSearchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    shopState.search = el('shopSearchInput').value.trim();
    shopState.page = 1;
    refreshShop();
  });
  el('sortSelect').addEventListener('change', (e) => {
    shopState.sort = e.target.value;
    shopState.page = 1;
    refreshShop();
  });
  el('resetFilters').addEventListener('click', () => {
    shopState.search = ''; shopState.category = ''; shopState.sort = 'newest'; shopState.page = 1;
    el('shopSearchInput').value = ''; el('sortSelect').value = 'newest';
    refreshShop();
  });

  await loadCategoryFilter();
  await loadShopProducts();
}

async function loadCategoryFilter() {
  const list = el('catFilter');
  try {
    const categories = await api('/categories/');
    const items = [{ id: '', name: 'All products', product_count: categories.reduce((s, c) => s + c.product_count, 0) }]
      .concat(categories);
    list.innerHTML = items.map((c) => (
      '<li><button type="button" data-id="' + c.id + '" class="' +
      (String(shopState.category) === String(c.id) ? 'active' : '') + '">' +
      '<span>' + escapeHtml(c.name) + '</span>' +
      '<span class="count">' + c.product_count + '</span>' +
      '</button></li>'
    )).join('');
    list.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        shopState.category = btn.dataset.id;
        shopState.page = 1;
        refreshShop();
      });
    });
  } catch (e) {
    list.innerHTML = '<li class="muted">' + escapeHtml(e.message) + '</li>';
  }
}

async function refreshShop() {
  pushShopURL();
  await loadShopProducts();
  await loadCategoryFilter();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function loadShopProducts() {
  const grid = el('productsGrid');
  const countLine = el('resultCount');
  const params = new URLSearchParams();
  if (shopState.search) params.set('search', shopState.search);
  if (shopState.category) params.set('category', shopState.category);
  params.set('ordering', SORT_MAP[shopState.sort] || '-created_at');
  params.set('page', String(shopState.page));

  grid.innerHTML = '<div class="loading-block">Loading products...</div>';
  countLine.textContent = 'Loading...';

  try {
    const data = await api('/products/?' + params.toString());
    const total = data.count;
    const from = total === 0 ? 0 : (shopState.page - 1) * 12 + 1;
    const to = from + data.results.length - 1;
    countLine.textContent = total
      ? 'Showing ' + from + '\u2013' + to + ' of ' + total + ' product' + (total === 1 ? '' : 's')
      : 'No products match your filters.';

    grid.innerHTML = data.results.length
      ? data.results.map(productCardHTML).join('')
      : emptyStateHTML('Try a different search term or category.');

    renderPagination(el('pagination'), shopState.page, Math.ceil(total / 12), (p) => {
      shopState.page = p; refreshShop();
    });
  } catch (e) {
    grid.innerHTML = emptyStateHTML(e.message);
  }
}

function renderPagination(container, current, totalPages, go) {
  if (!container || totalPages <= 1) { if (container) container.innerHTML = ''; return; }
  let html = '<button class="page-btn" ' + (current <= 1 ? 'disabled' : '') + ' data-p="' + (current - 1) + '">&laquo;</button>';
  const start = Math.max(1, Math.min(current - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  for (let p = start; p <= end; p += 1) {
    html += '<button class="page-btn ' + (p === current ? 'active' : '') + '" data-p="' + p + '">' + p + '</button>';
  }
  html += '<button class="page-btn" ' + (current >= totalPages ? 'disabled' : '') + ' data-p="' + (current + 1) + '">&raquo;</button>';
  container.innerHTML = html;
  container.querySelectorAll('button[data-p]').forEach((btn) => {
    btn.addEventListener('click', () => go(parseInt(btn.dataset.p, 10)));
  });
}

/* ==================== PRODUCT DETAILS PAGE ==================== */
let detailQty = 1;

async function initDetail() {
  const id = getQueryParam('id');
  const mount = el('detailMount');
  if (!id) {
    mount.innerHTML = emptyStateHTML('No product selected. Go back to the shop and pick a product.');
    return;
  }

  try {
    const product = await api('/products/' + id + '/');
    el('crumbName').textContent = product.name;
    renderDetail(product);
    loadRelated(product);
  } catch (e) {
    mount.innerHTML = emptyStateHTML(e.message);
  }
}

function renderDetail(p) {
  const mount = el('detailMount');
  detailQty = 1;
  const image = p.image
    ? '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '">'
    : '<div style="display:grid;place-items:center;height:100%;color:#94a3b8;font-size:64px;font-weight:800">' + escapeHtml((p.name || '?').charAt(0)) + '</div>';
  const out = !p.in_stock;

  mount.innerHTML =
    '<div class="detail-layout">' +
      '<div class="detail-media">' + image + '</div>' +
      '<div class="detail-info">' +
        '<p class="pc-cat">' + escapeHtml(p.category_name || 'General') + '</p>' +
        '<h1>' + escapeHtml(p.name) + '</h1>' +
        '<div class="detail-rating">' + starsHTML(p.rating) + '<span>' + Number(p.rating).toFixed(1) + ' / 5</span></div>' +
        '<div class="detail-price">' + formatPrice(p.price) + '</div>' +
        (out
          ? '<span class="stock-badge out">Out of stock</span>'
          : '<span class="stock-badge in">In stock &mdash; ' + p.stock + ' available</span>') +
        '<p class="detail-desc">' + escapeHtml(p.description || 'No description provided for this product yet.') + '</p>' +
        '<div class="qty-stepper">' +
          '<button type="button" id="qtyMinus" aria-label="Decrease quantity">' + icon('minus') + '</button>' +
          '<input type="number" id="qtyInput" value="1" min="1" max="' + Math.max(p.stock, 1) + '" aria-label="Quantity">' +
          '<button type="button" id="qtyPlus" aria-label="Increase quantity">' + icon('plus') + '</button>' +
        '</div>' +
        '<div class="detail-actions">' +
          '<button class="btn btn-primary btn-lg" id="detailAddBtn"' + (out ? ' disabled' : '') + '>' + icon('cart') + ' Add to cart</button>' +
          '<a class="btn btn-outline btn-lg" href="cart.html">Go to cart</a>' +
        '</div>' +
        '<div class="detail-meta">' +
          '<span>Category: <strong>' + escapeHtml(p.category_name || 'General') + '</strong></span>' +
          '<span>Added: <strong>' + new Date(p.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) + '</strong></span>' +
          '<span>SKU: <strong>NM-' + String(p.id).padStart(4, '0') + '</strong></span>' +
        '</div>' +
      '</div>' +
    '</div>';

  const qtyInput = el('qtyInput');
  const clampQty = () => {
    detailQty = Math.max(1, Math.min(parseInt(qtyInput.value || '1', 10) || 1, Math.max(p.stock, 1)));
    qtyInput.value = detailQty;
  };
  el('qtyMinus').addEventListener('click', () => { qtyInput.value = detailQty - 1; clampQty(); });
  el('qtyPlus').addEventListener('click', () => { qtyInput.value = detailQty + 1; clampQty(); });
  qtyInput.addEventListener('change', clampQty);
  el('detailAddBtn').addEventListener('click', () => addToCart(p.id, detailQty));
}

async function loadRelated(product) {
  const grid = el('relatedGrid');
  if (!product.category) { grid.innerHTML = ''; return; }
  try {
    const data = await api('/products/?category=' + product.category.id + '&ordering=-rating&page_size=9');
    const related = data.results.filter((p) => p.id !== product.id).slice(0, 4);
    grid.innerHTML = related.map(productCardHTML).join('');
  } catch {
    grid.innerHTML = '';
  }
}

/* ==================== PAGE BOOT ==================== */
document.addEventListener('DOMContentLoaded', () => {
  if (el('featuredGrid')) initHome();
  if (el('productsGrid')) initShop();
  if (el('detailMount')) initDetail();
});
