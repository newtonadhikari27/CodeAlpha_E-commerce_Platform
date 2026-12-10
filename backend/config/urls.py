"""Root URL configuration.

Order matters:
1. Django admin, API endpoints, media files
2. Frontend catch-all (serves the HTML/CSS/JS store) LAST
"""
from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve as media_serve

from .views import frontend

urlpatterns = [
    path('admin/', admin.site.urls),

    # Authentication endpoints (register / login / logout / profile / refresh)
    path('api/auth/', include('accounts.urls')),

    # Products + categories
    path('api/', include('products.urls')),

    # Shopping cart
    path('api/', include('cart.urls')),

    # Orders
    path('api/', include('orders.urls')),

    # Admin dashboard endpoints (custom admin panel)
    path('api/', include('api.urls')),
]

# Serve uploaded product images (simple dev setup; use a CDN/nginx in production).
urlpatterns += [
    re_path(r'^media/(?P<path>.*)$', media_serve, {'document_root': settings.MEDIA_ROOT}),
]

# The vanilla-JS frontend — must stay LAST (catch-all).
urlpatterns += [
    re_path(r'^(?P<path>.*)$', frontend),
]
