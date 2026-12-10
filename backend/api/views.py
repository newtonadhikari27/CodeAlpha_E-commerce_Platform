"""Admin-only endpoints that power the custom admin panel (frontend/admin.html).

Every view below requires IsAdminRole (see accounts/permissions.py).
"""
from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsAdminRole
from orders.models import Order
from orders.serializers import AdminOrderSerializer
from products.models import Product
from products.serializers import ProductSerializer


class AdminDashboardView(APIView):
    """GET /api/admin/dashboard/ — KPIs, recent orders and low-stock alerts."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        status_counts = dict(
            Order.objects.values_list('order_status')
            .annotate(c=Count('id'))
        )
        recent = (Order.objects.select_related('user')
                  .prefetch_related('items__product')[:5])

        return Response({
            'total_users': User.objects.count(),
            'total_products': Product.objects.count(),
            'total_orders': Order.objects.count(),
            'total_revenue': float(
                Order.objects.exclude(order_status='Cancelled')
                .aggregate(s=Sum('total_amount'))['s'] or 0),
            'pending_orders': Order.objects.filter(order_status='Pending').count(),
            'out_of_stock_count': Product.objects.filter(stock=0).count(),
            'low_stock_count': Product.objects.filter(stock__gt=0, stock__lte=5).count(),
            'status_breakdown': {
                choice[0]: status_counts.get(choice[0], 0)
                for choice in Order.STATUS_CHOICES
            },
            'recent_orders': AdminOrderSerializer(
                recent, many=True, context={'request': request}).data,
            'low_stock_products': ProductSerializer(
                Product.objects.filter(stock__lte=5).order_by('stock')[:6],
                many=True, context={'request': request}).data,
        })


class AdminOrderListView(generics.ListAPIView):
    """GET /api/admin/orders/ — all orders with ?status= and ?search= filters."""

    serializer_class = AdminOrderSerializer
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        qs = (Order.objects.select_related('user')
              .prefetch_related('items__product'))
        params = self.request.query_params

        status_filter = params.get('status')
        if status_filter:
            qs = qs.filter(order_status=status_filter)

        search = params.get('search')
        if search:
            qs = qs.filter(
                Q(unique_order_id__icontains=search)
                | Q(user__email__icontains=search)
                | Q(user__name__icontains=search)
            )
        return qs


class AdminOrderStatusUpdateView(APIView):
    """
    PUT /api/admin/orders/<id>/status/ — update fulfilment state.

    Body: {"order_status": "Shipped"} and optionally {"payment_status": "Paid"}.
    When a COD order is delivered, payment is auto-marked as Paid.
    """
    permission_classes = [IsAdminRole]

    def put(self, request, pk):
        order = get_object_or_404(Order, pk=pk)
        data = request.data

        new_status = data.get('order_status')
        if new_status:
            valid_statuses = [choice[0] for choice in Order.STATUS_CHOICES]
            if new_status not in valid_statuses:
                return Response(
                    {'detail': f'order_status must be one of: {", ".join(valid_statuses)}.'},
                    status=400)
            order.order_status = new_status

        new_payment = data.get('payment_status')
        if new_payment:
            valid_payments = [choice[0] for choice in Order.PAYMENT_STATUS_CHOICES]
            if new_payment not in valid_payments:
                return Response(
                    {'detail': f'payment_status must be one of: {", ".join(valid_payments)}.'},
                    status=400)
            order.payment_status = new_payment

        # Cash on Delivery is collected when the parcel is delivered.
        if (order.order_status == 'Delivered' and order.payment_method == 'COD'
                and not new_payment):
            order.payment_status = 'Paid'

        order.save()
        return Response(AdminOrderSerializer(order, context={'request': request}).data)


class AdminUserListView(generics.ListAPIView):
    """GET /api/admin/users/ — user overview with order counts (read-only)."""

    permission_classes = [IsAdminRole]
    pagination_class = None

    def get(self, request):
        users = (User.objects
                 .annotate(order_count=Count('orders', distinct=True))
                 .order_by('-date_joined'))
        data = [
            {
                'id': user.id,
                'name': user.name,
                'email': user.email,
                'role': user.role,
                'phone': user.phone,
                'order_count': user.order_count,
                'date_joined': user.date_joined,
            }
            for user in users
        ]
        return Response(data)
