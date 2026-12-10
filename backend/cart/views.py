"""Cart endpoints. Every cart belongs to exactly one user (request.user)."""
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from products.models import Product
from .models import Cart, CartItem
from .serializers import CartSerializer


def get_user_cart(user) -> Cart:
    """Return (creating if needed) the user's single active cart."""
    cart, _ = Cart.objects.get_or_create(user=user)
    return cart


def cart_response(cart, status_code=200):
    data = CartSerializer(cart, context={'request': None}).data
    return Response(data, status=status_code)


class CartView(APIView):
    """GET /api/cart/ — the user's cart with items and totals."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return cart_response(get_user_cart(request.user))


class CartAddView(APIView):
    """POST /api/cart/add/ {product_id, quantity} — add a product (or increase qty)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            product_id = int(request.data.get('product_id'))
            quantity = int(request.data.get('quantity', 1))
        except (TypeError, ValueError):
            return Response({'detail': 'product_id and quantity must be integers.'}, status=400)

        if quantity < 1:
            return Response({'detail': 'Quantity must be at least 1.'}, status=400)

        product = Product.objects.filter(id=product_id).first()
        if not product:
            return Response({'detail': 'Product not found.'}, status=404)

        cart = get_user_cart(request.user)
        existing = CartItem.objects.filter(cart=cart, product=product).first()
        current_qty = existing.quantity if existing else 0
        new_qty = current_qty + quantity

        # Stock guard: never allow more than what is actually available.
        if new_qty > product.stock:
            if product.stock == 0:
                return Response({'detail': f'"{product.name}" is out of stock.'}, status=400)
            return Response(
                {'detail': f'Only {product.stock} unit(s) of "{product.name}" available '
                           f'(you already have {current_qty} in your cart).'},
                status=400,
            )

        if existing:
            existing.quantity = new_qty
            existing.save(update_fields=['quantity'])
        else:
            CartItem.objects.create(cart=cart, product=product, quantity=quantity)

        return cart_response(cart, status_code=201)


class CartUpdateView(APIView):
    """PUT /api/cart/update/<item_id>/ {quantity} — change an item quantity."""

    permission_classes = [IsAuthenticated]

    def put(self, request, item_id):
        item = CartItem.objects.filter(
            id=item_id, cart__user=request.user).select_related('product').first()
        if not item:
            return Response({'detail': 'Cart item not found.'}, status=404)

        try:
            quantity = int(request.data.get('quantity'))
        except (TypeError, ValueError):
            return Response({'detail': 'quantity must be an integer.'}, status=400)

        if quantity < 1:
            return Response({'detail': 'Quantity must be at least 1 — remove the item instead.'}, status=400)
        if quantity > item.product.stock:
            return Response(
                {'detail': f'Only {item.product.stock} unit(s) of "{item.product.name}" available.'},
                status=400)

        item.quantity = quantity
        item.save(update_fields=['quantity'])
        return cart_response(item.cart)


class CartRemoveView(APIView):
    """DELETE /api/cart/remove/<item_id>/ — remove an item from the cart."""

    permission_classes = [IsAuthenticated]

    def delete(self, request, item_id):
        item = CartItem.objects.filter(id=item_id, cart__user=request.user).first()
        if not item:
            return Response({'detail': 'Cart item not found.'}, status=404)
        cart = item.cart
        item.delete()
        return cart_response(cart)
