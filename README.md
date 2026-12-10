# NovaMart — CodeAlpha E-Commerce Store

A complete, modern e-commerce web application built for the **CodeAlpha Full-Stack Internship (Task 1)**.

- **Backend:** Python + Django + Django REST Framework + Simple JWT
- **Frontend:** HTML5, CSS3, vanilla JavaScript (Fetch API) — no frameworks
- **Design:** clean, minimal and responsive (mobile / tablet / desktop)
- **Payments:** Cash on Delivery (COD)

---

## Features

| Area | What you get |
| --- | --- |
| Home page | Navbar with search + live cart badge, hero section, categories, featured products, new arrivals, promo banner, footer |
| Shop | Product cards, search, category filter, price/rating sorting, pagination, stock badges |
| Product details | Large image, description, stock status, quantity selector, add-to-cart, related products |
| Auth | Register / login / logout with JWT, password hashing, profile page, protected pages |
| Cart | Add / update / remove items, live badge, database persistence, stock guards |
| Checkout | Shipping form, server-side total calculation, **database transaction** (order + items + stock decrement), unique order ID, COD |
| Orders | Order history, detail with items, status timeline (Pending → Confirmed → Shipped → Delivered) |
| Admin | Dashboard KPIs, order status management, product CRUD with image upload, user list — plus the classic Django admin |
| Security | JWT + session auth, CSRF middleware, order isolation (404 on other users' orders), server-side pricing, env-based secrets, CORS/ALLOWED_HOSTS config |

## Project structure

```
CodeAlpha_EcommerceStore/
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example              # copy to .env
│   ├── config/                   # settings, urls, wsgi/asgi, pagination
│   ├── accounts/                 # custom User (email login) + auth APIs
│   ├── products/                 # Category, Product + seed_data command
│   ├── cart/                     # Cart, CartItem APIs
│   ├── orders/                   # Order, OrderItem + transactional checkout
│   ├── api/                      # admin dashboard endpoints
│   └── media/                    # uploaded/generated product images
├── frontend/
│   ├── index.html  products.html  product-details.html  cart.html
│   ├── login.html  register.html  checkout.html  orders.html  admin.html
│   ├── css/ (style.css, responsive.css)
│   └── js/  (main.js, products.js, cart.js, auth.js, checkout.js, orders.js, admin.js)
├── .gitignore
└── README.md
```

## Quick start

Prerequisites: **Python 3.10+** (3.11/3.12 recommended).

```bash
# 1. Enter the project and create a virtual environment
cd CodeAlpha_EcommerceStore/backend
python -m venv venv

# activate it:
source venv/bin/activate        # macOS / Linux
# venv\Scripts\activate         # Windows

# 2. Install dependencies
pip install -r requirements.txt

# 3. Create the database (migrations are included)
python manage.py migrate

# 4. Load demo data (6 categories, 24 products, demo users, sample orders)
python manage.py seed_data

# 5. Run the development server
python manage.py runserver
```

Then open **http://127.0.0.1:8000** — Django serves the API, the admin panel
and the whole frontend from one origin. That's it.

### Demo accounts (created by `seed_data`)

| Role | Email | Password |
| --- | --- | --- |
| Store admin | `admin@novamart.dev` | `Admin@1234` |
| Customer | `jane@example.com` | `User@1234` |

- Custom admin panel (UI): <http://127.0.0.1:8000/admin.html>
- Django admin (models): <http://127.0.0.1:8000/admin/> (same admin account)

### Optional environment file

The app runs without a `.env`, but for production (or a custom secret) copy
`backend/.env.example` → `backend/.env` and edit the values. Secrets are read
from environment variables — never hard-coded.

## REST API overview

All endpoints are JSON. Authenticated requests use the header
`Authorization: Bearer <access_token>`.

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register/` | public | Create account (returns JWT) |
| POST | `/api/auth/login/` | public | Email + password → JWT tokens |
| POST | `/api/auth/logout/` | user | Blacklist refresh token |
| POST | `/api/auth/token/refresh/` | public | Refresh access token |
| GET/PUT/PATCH | `/api/auth/profile/` | user | View / update own profile |
| GET | `/api/products/` | public | List + `?search= ?category= ?featured= ?ordering= ?page=` |
| POST | `/api/products/` | admin | Create product (JSON or multipart image) |
| GET | `/api/products/<id>/` | public | Product detail |
| PUT/DELETE | `/api/products/<id>/` | admin | Update / delete product |
| GET | `/api/categories/` | public | Categories with product counts |
| GET | `/api/cart/` | user | Current cart with totals |
| POST | `/api/cart/add/` | user | Add `{product_id, quantity}` |
| PUT | `/api/cart/update/<item_id>/` | user | Change quantity |
| DELETE | `/api/cart/remove/<item_id>/` | user | Remove item |
| POST | `/api/orders/create/` | user | Checkout (COD) — server computes total |
| GET | `/api/orders/` | user | Own order history (paginated) |
| GET | `/api/orders/<order_id>/` | user | Order detail (own orders only) |
| GET | `/api/admin/dashboard/` | admin | KPIs, recent orders, low stock |
| GET | `/api/admin/orders/` | admin | All orders (`?status=`, `?search=`) |
| PUT | `/api/admin/orders/<id>/status/` | admin | Update order / payment status |
| GET | `/api/admin/users/` | admin | User overview with order counts |

## Security highlights

1. **Password hashing** — Django's PBKDF2 hasher; passwords are never stored or logged in plain text.
2. **Server-side pricing** — order totals are computed from `Product.price` in the database; frontend values are ignored.
3. **Transactional checkout** — `Order`, `OrderItem` creation and stock decrement run inside `transaction.atomic()` with `select_for_update()` row locks, so concurrent orders cannot oversell.
4. **Order isolation** — order lookups always filter by the requesting user; someone else's order ID returns 404.
5. **Role-based access** — product writes and all `/api/admin/*` endpoints require the admin role (`IsAdminRole` / `IsAdminOrReadOnly` permissions).
6. **CSRF protection** — Django's CSRF middleware is enabled (session auth and the browsable API are protected; the JWT frontend is stateless).
7. **Input validation** — DRF serializers validate every field; password strength rules come from Django's validators.
8. **Secrets via environment** — `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, CORS origins are read from `.env` (see `.env.example`).
9. **XSS-safe rendering** — every dynamic value in the frontend is HTML-escaped before insertion.

## Serving the frontend from another port (optional)

By default open `http://127.0.0.1:8000` (single origin, nothing to configure).
If you prefer VS Code Live Server or another static server for the frontend,
start it on any allowed port (5500, 3000, ...) and the frontend will
automatically target `http://127.0.0.1:8000/api` (CORS is pre-configured).

## Pushing to GitHub

```bash
cd CodeAlpha_EcommerceStore
git init
git add .
git commit -m "CodeAlpha Task 1: E-Commerce Store (Django + DRF + vanilla JS)"
git branch -M main
git remote add origin https://github.com/<your-username>/CodeAlpha_EcommerceStore.git
git push -u origin main
```

`.gitignore` already excludes `db.sqlite3`, `venv/`, `media/`, `__pycache__/`
and `.env` — so no secrets or local files get committed.

## Deployment guide (short version)

1. **Environment:** set `DEBUG=False`, a strong `SECRET_KEY`, and
   `ALLOWED_HOSTS=yourdomain.com,www.yourdomain.com`.
2. **Database:** switch to PostgreSQL (ready-made settings block is in
   `config/settings.py`), then run `python manage.py migrate`.
3. **Static + media:** run `python manage.py collectstatic` and serve
   `STATIC/` and `MEDIA/` via nginx or a CDN (or add WhiteNoise for static).
4. **Server:** run with Gunicorn:
   `gunicorn config.wsgi:application --bind 0.0.0.0:8000` behind nginx.
5. **One-click platforms (Render/Railway/PythonAnywhere):** set the env vars
   from `.env.example`, use the build command
   `pip install -r requirements.txt && python manage.py migrate && python manage.py collectstatic --noinput`
   and the start command `gunicorn config.wsgi:application`.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `ModuleNotFoundError` | Activate the virtual environment first. |
| `*The installed database doesn't match*` / migration errors | Delete `db.sqlite3`, then `python manage.py migrate` again. |
| Empty shop pages | Run `python manage.py seed_data` and refresh. |
| `Cannot reach the server` toast | The Django server is not running — `python manage.py runserver`. |
| CORS errors (frontend on a custom port) | Add your origin to `CORS_ALLOWED_ORIGINS` in `backend/.env`. |

---

Built as a learning project for the CodeAlpha Full-Stack Internship — feel free to extend it (Stripe payments, product reviews, wishlists...).
