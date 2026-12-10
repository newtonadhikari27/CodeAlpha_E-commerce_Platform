"""Order endpoints — the critical, transaction-safe checkout flow."""
import uuid

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.crypto import get_random_string
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from cart.models import Cart
from products.models import Product
from .models import Order, OrderItem
from .serializers import OrderCreateSerializer, OrderSerializer


def generate_order_id() -> str:
    """Human-friendly unique order id, e.g. ORD-20260115-7K2M9Q."""
    while True:
        candidate = (
            f'ORD-{timezone.localtime(timezone.now()):%Y%m%d}-'
            f'{get_random_string(length=6, allowed_chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789")}'
        )
        if not Order.objects.filter(unique_order_id=candidate).exists():
            return candidate


class OrderCreateView(APIView):
    """
    POST /api/orders/create/ — place an order from the current cart (COD).

    Runs inside ONE database transaction:
      1. lock product rows (select_for_update) so concurrent checkouts
         cannot oversell stock,
      2. validate stock for every cart item,
      3. compute total SERVER-SIDE from Product.price (never trust the frontend),
      4. create Order + OrderItems, decrement stock, clear the cart.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        cart = (Cart.objects.filter(user=request.user)
                .prefetch_related('items__product').first())
        if not cart or not cart.items.exists():
            return Response({'detail': 'Your cart is empty.'}, status=400)

        with transaction.atomic():
            cart_items = list(cart.items.select_related('product'))

            # 1. Lock the product rows for the duration of the transaction.
            product_ids = [item.product_id for item in cart_items]
            products = {
                p.id: p
                for p in Product.objects.select_for_update().filter(id__in=product_ids)
            }

            # 2. Validate stock for every line BEFORE writing anything.
            stock_errors = []
            for item in cart_items:
                product = products[item.product_id]
                if item.quantity > product.stock:
                    stock_errors.append(
                        f'"{product.name}": only {product.stock} left in stock')
            if stock_errors:
                return Response(
                    {'detail': 'Some items are out of stock.', 'errors': stock_errors},
                    status=400,
                )

            # 3. Server-side total from trusted Product.price values.
            total = sum(
                (products[item.product_id].price * item.quantity for item in cart_items),
                start=0,
            )

            # 4. Create the order + items, decrement stock, empty the cart.
            order = Order.objects.create(
                user=request.user,
                unique_order_id=generate_order_id(),
                shipping_name=data['shipping_name'],
                shipping_email=data['shipping_email'],
                shipping_address=data['shipping_address'],
                phone=data['phone'],
                total_amount=total,
                payment_method=data['payment_method'],   # COD only
                payment_status='Pending',
                order_status='Pending',
            )
            for item in cart_items:
                product = products[item.product_id]
                OrderItem.objects.create(
                    order=order,
                    product=product,
                    product_name=product.name,
                    quantity=item.quantity,
                    price=product.price,     # price snapshot at purchase time
                )
                product.stock -= item.quantity
                product.save(update_fields=['stock'])
            cart.items.all().delete()

        return Response(OrderSerializer(order).data, status=201)


class OrderListView(generics.ListAPIView):
    """GET /api/orders/ — the logged-in user's orders (paginated, newest first)."""
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (Order.objects.filter(user=self.request.user)
                .prefetch_related('items__product'))


class OrderDetailView(APIView):
    """
    GET /api/orders/<unique_order_id>/ — order tracking detail.

    Order isolation: the lookup always includes user=request.user, so trying
    to open somebody else's order id returns 404 (existence is not leaked).
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, order_id):
        order = get_object_or_404(
            Order.objects.prefetch_related('items__product'),
            unique_order_id=order_id,
            user=request.user,
        )
        return Response(OrderSerializer(order).data)
