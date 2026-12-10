/* ============================================================
   NovaMart — admin.js
   Custom admin panel: dashboard KPIs, order status management,
   product CRUD (with image upload) and user overview.
   Uses the admin-only endpoints under /api/admin/*.
   ============================================================ */

'use strict';

const ORDER_STATUSES = ['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
const adminProductState = { page: 1, editingId: null };

document.addEventListener('DOMContentLoaded', () => {
  if (!el('adminPanel')) return; // not the admin page

  if (!isLoggedIn()) {
    window.location.href = 'login.html?next=admin.html';
    return;
  }
  const user = getUser();
  if (!user || !(user.role === 'admin' || user.is_superuser)) {
    el('adminDenied').style.display = '';
    el('adminPanel').style.display = 'none';
    document.getElementById('footer-root').style.display = 'none';
    return;
  }

  el('adminPanel').style.display = '';
  wireTabs();
  wireProductForm();

  // Deep links: admin.html#orders etc.
  const hash = (window.location.hash || '#dashboard').replace('#', '');
  activateTab(['dashboard', 'orders', 'products', 'users'].includes(hash) ? hash : 'dashboard');
});

/* ---------------- tabs ---------------- */
function wireTabs() {
  document.querySelectorAll('.admin-nav a[data-tab]').forEach((tab) => {
    tab.addEventListener('click', (e) => {
      e.preventDefault();
      activateTab(tab.dataset.tab);
    });
  });
}

function activateTab(name) {
  document.querySelectorAll('.admin-nav a[data-tab]').forEach((t) => {
    t.classList.toggle('active', t.dataset.tab === name);
  });
  ['dashboard', 'orders', 'products', 'users'].forEach((tab) => {
    el('tab-' + tab).hidden = tab !== name;
  });
  history.replaceState(null, '', '#' + name);

  if (name === 'dashboard') loadDashboard();
  if (name === 'orders') loadAdminOrders();
  if (name === 'products') { loadAdminCategories(); loadAdminProducts(); }
  if (name === 'users') loadAdminUsers();
}

/* ---------------- dashboard ---------------- */
async function loadDashboard() {
  const grid = el('statGrid');
  try {
    const data = await api('/admin/dashboard/');
    const money = formatPrice(data.total_revenue);

    grid.innerHTML = [
      ['i1', 'users', 'Customers', data.total_users],
      ['i2', 'tag', 'Products', data.total_products],
      ['i3', 'box', 'Orders', data.total_orders + (data.pending_orders ? ' (' + data.pending_orders + ' pending)' : '')],
      ['i4', 'dollar', 'Revenue (COD)', money],
    ].map(([color, ic, label, value]) => (
      '<div class="stat-card">' +
        '<div class="stat-icon ' + color + '">' + icon(ic) + '</div>' +
        '<div><div class="stat-value">' + value + '</div>' +
        '<div class="stat-label">' + label + '</div></div>' +
      '</div>'
    )).join('');

    el('recentOrdersBody').innerHTML = (data.recent_orders || []).map((o) => (
      '<tr>' +
        '<td class="td-strong">' + escapeHtml(o.unique_order_id) + '</td>' +
        '<td>' + escapeHtml(o.user_name) + '<div class="td-muted">' + escapeHtml(o.user_email) + '</div></td>' +
        '<td class="td-strong">' + formatPrice(o.total_amount) + '</td>' +
        '<td>' + statusBadge(o.order_status) + '</td>' +
        '<td class="td-muted">' + new Date(o.created_at).toLocaleDateString() + '</td>' +
      '</tr>'
    )).join('') || '<tr><td colspan="5" class="td-muted">No orders yet.</td></tr>';

    const low = data.low_stock_products || [];
    el('lowStockList').innerHTML = low.length
      ? low.map((p) => (
          '<div class="mini-item">' +
            (p.image ? '<img src="' + escapeHtml(p.image) + '" alt="">' : '') +
            '<span class="mi-name">' + escapeHtml(p.name) + '</span>' +
            '<span class="status-badge ' + (p.stock === 0 ? 'st-cancelled' : 'st-pending') + '">' +
              (p.stock === 0 ? 'Out of stock' : p.stock + ' left') + '</span>' +
          '</div>'
        )).join('')
      : 'All products are well stocked.';
  } catch (err) {
    grid.innerHTML = '<div class="loading-block">' + escapeHtml(err.message) + '</div>';
  }
}

function statusBadge(status) {
  return '<span class="status-badge st-' + String(status).toLowerCase() + '">' + escapeHtml(status) + '</span>';
}

/* ---------------- orders ---------------- */
let ordersStatusFilter = '';

async function loadAdminOrders() {
  const filterBox = el('ordersFilter');
  const body = el('ordersTableBody');

  // Build filter chips (with counts from the dashboard breakdown).
  try {
    const dash = await api('/admin/dashboard/');
    const counts = dash.status_breakdown || {};
    const total = dash.total_orders;
    const chips = [['', 'All (' + total + ')']]
      .concat(ORDER_STATUSES.map((s) => [s, s + ' (' + (counts[s] || 0) + ')']));
    filterBox.innerHTML = chips.map(([value, label]) => (
      '<button class="chip ' + (ordersStatusFilter === value ? 'active' : '') + '" data-status="' + value + '">' + label + '</button>'
    )).join('');
    filterBox.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        ordersStatusFilter = chip.dataset.status;
        loadAdminOrders();
      });
    });
  } catch { /* chips are optional — the table below still loads */ }

  try {
    const params = ordersStatusFilter ? '?status=' + encodeURIComponent(ordersStatusFilter) : '?page_size=60';
    const data = await api('/admin/orders/' + params);
    const orders = data.results || data;

    body.innerHTML = orders.length ? orders.map((o) => (
      '<tr>' +
        '<td class="td-strong">' + escapeHtml(o.unique_order_id) + '</td>' +
        '<td>' + escapeHtml(o.user_name) + '<div class="td-muted">' + escapeHtml(o.user_email) + '</div></td>' +
        '<td>' + (o.items || []).length + '</td>' +
        '<td class="td-strong">' + formatPrice(o.total_amount) + '</td>' +
        '<td>' + statusBadge(o.payment_status) + '</td>' +
        '<td><select class="select" data-order-id="' + o.id + '">' +
          ORDER_STATUSES.map((s) => (
            '<option value="' + s + '"' + (s === o.order_status ? ' selected' : '') + '>' + s + '</option>'
          )).join('') +
        '</select></td>' +
        '<td class="td-muted">' + new Date(o.created_at).toLocaleDateString() + '</td>' +
      '</tr>'
    )).join('') : '<tr><td colspan="7" class="td-muted">No orders found.</td></tr>';

    body.querySelectorAll('select[data-order-id]').forEach((select) => {
      select.addEventListener('change', () => updateOrderStatus(select.dataset.orderId, select.value));
    });
  } catch (err) {
    body.innerHTML = '<tr><td colspan="7" class="td-muted">' + escapeHtml(err.message) + '</td></tr>';
  }
}

async function updateOrderStatus(orderId, newStatus) {
  try {
    await api('/admin/orders/' + orderId + '/status/', {
      method: 'PUT',
      body: { order_status: newStatus },
    });
    toast('Order marked as ' + newStatus + '.');
    loadAdminOrders();
  } catch (err) {
    toast(err.message, 'error');
    loadAdminOrders();
  }
}

/* ---------------- products ---------------- */
async function loadAdminCategories() {
  try {
    const categories = await api('/categories/');
    const select = el('pfCategory');
    select.innerHTML = categories.map((c) => (
      '<option value="' + c.id + '">' + escapeHtml(c.name) + '</option>'
    )).join('');
  } catch { /* the products table will surface the error instead */ }
}

async function loadAdminProducts() {
  const body = el('productsTableBody');
  try {
    const data = await api('/products/?page=' + adminProductState.page + '&page_size=10&ordering=-created_at');
    body.innerHTML = (data.results || []).map((p) => (
      '<tr>' +
        '<td>' + (p.image ? '<img class="thumb" src="' + escapeHtml(p.image) + '" alt="">' : '') + '</td>' +
        '<td class="td-strong">' + escapeHtml(p.name) +
          (p.is_featured ? ' <span class="status-badge st-confirmed">Featured</span>' : '') + '</td>' +
        '<td>' + escapeHtml(p.category_name || '—') + '</td>' +
        '<td class="td-strong">' + formatPrice(p.price) + '</td>' +
        '<td>' + (p.stock === 0
          ? '<span class="status-badge st-cancelled">0</span>'
          : p.stock) + '</td>' +
        '<td>' + Number(p.rating).toFixed(1) + '</td>' +
        '<td>' +
          '<button class="icon-btn" data-edit="' + p.id + '" title="Edit">' + icon('edit') + '</button> ' +
          '<button class="icon-btn danger" data-delete="' + p.id + '" title="Delete">' + icon('trash') + '</button>' +
        '</td>' +
      '</tr>'
    )).join('') || '<tr><td colspan="7" class="td-muted">No products yet.</td></tr>';

    renderPagination(el('productsPagination'), adminProductState.page,
      Math.ceil(data.count / 10), (p) => { adminProductState.page = p; loadAdminProducts(); });

    body.querySelectorAll('button[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => editProduct(parseInt(btn.dataset.edit, 10)));
    });
    body.querySelectorAll('button[data-delete]').forEach((btn) => {
      btn.addEventListener('click', () => deleteProduct(parseInt(btn.dataset.delete, 10)));
    });
  } catch (err) {
    body.innerHTML = '<tr><td colspan="7" class="td-muted">' + escapeHtml(err.message) + '</td></tr>';
  }
}

function resetProductForm() {
  adminProductState.editingId = null;
  el('productFormTitle').textContent = 'Add a new product';
  el('productForm').reset();
  el('pfId').value = '';
  el('pfSubmit').textContent = 'Save product';
}

function wireProductForm() {
  el('pfCancel').addEventListener('click', resetProductForm);

  el('productForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = el('productFormError');
    errorBox.classList.remove('show');

    const formData = new FormData();
    formData.append('name', el('pfName').value.trim());
    formData.append('category', el('pfCategory').value);
    formData.append('price', el('pfPrice').value);
    formData.append('stock', el('pfStock').value);
    formData.append('rating', el('pfRating').value || 0);
    formData.append('is_featured', el('pfFeatured').value);
    formData.append('description', el('pfDescription').value.trim());
    const imageFile = el('pfImage').files[0];
    if (imageFile) formData.append('image', imageFile);

    const editing = adminProductState.editingId;
    try {
      if (editing) {
        await api('/products/' + editing + '/', { method: 'PUT', formData });
        toast('Product updated.');
      } else {
        await api('/products/', { method: 'POST', formData });
        toast('Product created.');
      }
      resetProductForm();
      loadAdminProducts();
    } catch (err) {
      errorBox.innerHTML = escapeHtml(err.message);
      errorBox.classList.add('show');
    }
  });
}

async function editProduct(productId) {
  try {
    const p = await api('/products/' + productId + '/');
    adminProductState.editingId = productId;
    el('productFormTitle').textContent = 'Edit product #' + productId;
    el('pfId').value = productId;
    el('pfName').value = p.name;
    el('pfCategory').value = p.category || '';
    el('pfPrice').value = p.price;
    el('pfStock').value = p.stock;
    el('pfRating').value = p.rating;
    el('pfFeatured').value = String(!!p.is_featured);
    el('pfDescription').value = p.description || '';
    el('pfSubmit').textContent = 'Update product';
    el('productFormPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteProduct(productId) {
  if (!window.confirm('Delete product #' + productId + '? This cannot be undone.')) return;
  try {
    await api('/products/' + productId + '/', { method: 'DELETE' });
    toast('Product deleted.');
    loadAdminProducts();
  } catch (err) {
    toast(err.message, 'error');
  }
}

/* ---------------- users ---------------- */
async function loadAdminUsers() {
  const body = el('usersTableBody');
  try {
    const users = await api('/admin/users/');
    body.innerHTML = users.map((u) => (
      '<tr>' +
        '<td class="td-strong">' + escapeHtml(u.name) + '</td>' +
        '<td>' + escapeHtml(u.email) + '</td>' +
        '<td>' + statusBadge(u.role === 'admin' ? 'confirmed' : 'pending').replace('Confirmed', 'Admin').replace('Pending', 'Customer') + '</td>' +
        '<td class="td-muted">' + escapeHtml(u.phone || '—') + '</td>' +
        '<td>' + u.order_count + '</td>' +
        '<td class="td-muted">' + new Date(u.date_joined).toLocaleDateString() + '</td>' +
      '</tr>'
    )).join('');
  } catch (err) {
    body.innerHTML = '<tr><td colspan="6" class="td-muted">' + escapeHtml(err.message) + '</td></tr>';
  }
}
