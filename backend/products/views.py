"""Catalog endpoints: product list/create, product detail, category list."""
from django.db.models import Q
from rest_framework import generics
from rest_framework.permissions import AllowAny

from accounts.permissions import IsAdminOrReadOnly
from .models import Category, Product
from .serializers import CategorySerializer, ProductSerializer

# Whitelisted ?ordering= values (prevents ordering on unexpected fields).
ALLOWED_ORDERING = {
    'price', '-price', 'name', '-name', 'rating', '-rating',
    'created_at', '-created_at', 'stock', '-stock',
}


class ProductListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/products/  — public, paginated catalogue with filters:
         ?search= &category=<id or name> &featured=true
         &min_price= &max_price= &ordering=price|-price|-rating|-created_at
    POST /api/products/  — admin only (JSON or multipart with image upload)
    """
    serializer_class = ProductSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        qs = Product.objects.select_related('category').order_by('-created_at')
        params = self.request.query_params

        search = params.get('search')
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(description__icontains=search))

        category = params.get('category')
        if category:
            if category.isdigit():
                qs = qs.filter(category_id=category)
            else:
                qs = qs.filter(category__name__iexact=category)

        if params.get('featured') in ('true', '1'):
            qs = qs.filter(is_featured=True)

        for param, lookup in (('min_price', 'price__gte'), ('max_price', 'price__lte')):
            raw = params.get(param)
            if raw:
                try:
                    qs = qs.filter(**{lookup: float(raw)})
                except (TypeError, ValueError):
                    pass  # ignore malformed filters

        ordering = params.get('ordering') or params.get('sort')
        if ordering in ALLOWED_ORDERING:
            qs = qs.order_by(ordering)

        return qs


class ProductDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET    /api/products/<id>/ — public product detail
    PUT    /api/products/<id>/ — admin only (JSON or multipart)
    DELETE /api/products/<id>/ — admin only
    """
    queryset = Product.objects.select_related('category')
    serializer_class = ProductSerializer
    permission_classes = [IsAdminOrReadOnly]


class CategoryListView(generics.ListAPIView):
    """GET /api/categories/ — public list with product counts."""
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    pagination_class = None  # small list — no pagination needed
