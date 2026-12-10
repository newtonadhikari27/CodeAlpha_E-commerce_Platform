/* ============================================================
   NovaMart — auth.js
   Login and registration (JWT saved to localStorage, session
   resumes automatically on every page thanks to main.js).
   ============================================================ */

'use strict';

function showFormError(id, message) {
  const box = el(id);
  if (!box) return;
  box.innerHTML = message;
  box.classList.add('show');
}

function hideFormError(id) {
  const box = el(id);
  if (!box) return;
  box.classList.remove('show');
  box.innerHTML = '';
}

function afterAuthSuccess(data, fallback) {
  saveSession(data);
  renderAuthArea();
  refreshCartBadge();
  const next = getQueryParam('next');
  window.location.href = next ? decodeURIComponent(next) : (fallback || 'index.html');
}

document.addEventListener('DOMContentLoaded', () => {
  /* ---------------- login ---------------- */
  const loginForm = el('loginForm');
  if (loginForm) {
    if (isLoggedIn()) { window.location.href = 'index.html'; return; }

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideFormError('loginError');
      const email = el('lEmail').value.trim();
      const password = el('lPassword').value;
      if (!email || !password) {
        showFormError('loginError', 'Please enter both email and password.');
        return;
      }
      const btn = el('loginBtn');
      btn.disabled = true; btn.textContent = 'Logging in...';
      try {
        const data = await api('/auth/login/', { method: 'POST', body: { email, password } });
        toast('Welcome back, ' + (data.user.name || 'shopper') + '!');
        afterAuthSuccess(data);
      } catch (err) {
        showFormError('loginError', escapeHtml(err.message));
        btn.disabled = false; btn.textContent = 'Log in';
      }
    });
  }

  /* ---------------- register ---------------- */
  const registerForm = el('registerForm');
  if (registerForm) {
    if (isLoggedIn()) { window.location.href = 'index.html'; return; }

    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideFormError('registerError');

      const name = el('rName').value.trim();
      const email = el('rEmail').value.trim();
      const phone = el('rPhone').value.trim();
      const address = el('rAddress').value.trim();
      const password = el('rPassword').value;
      const confirm = el('rConfirm').value;

      if (!name || !email || !password) {
        showFormError('registerError', 'Name, email and password are required.');
        return;
      }
      if (password.length < 8) {
        showFormError('registerError', 'Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirm) {
        showFormError('registerError', 'Passwords do not match.');
        return;
      }

      const btn = el('registerBtn');
      btn.disabled = true; btn.textContent = 'Creating account...';
      try {
        const data = await api('/auth/register/', {
          method: 'POST',
          body: { name, email, phone, address, password },
        });
        toast('Account created. Welcome to NovaMart!');
        afterAuthSuccess(data);
      } catch (err) {
        // Surface DRF field errors nicely (e.g. duplicate email).
        let html = escapeHtml(err.message);
        if (err.data && typeof err.data === 'object') {
          const parts = [];
          Object.entries(err.data).forEach(([field, msgs]) => {
            if (Array.isArray(msgs)) parts.push('<strong>' + escapeHtml(field) + ':</strong> ' + escapeHtml(msgs.join(' ')));
          });
          if (parts.length) html = parts.join('<br>');
        }
        showFormError('registerError', html);
        btn.disabled = false; btn.textContent = 'Create account';
      }
    });
  }
});
