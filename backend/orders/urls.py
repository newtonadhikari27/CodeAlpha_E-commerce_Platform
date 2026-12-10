from django.urls import path

from .views import OrderCreateView, OrderDetailView, OrderListView

urlpatterns = [
    # 'create/' must come before the <order_id> pattern.
    path('orders/create/', OrderCreateView.as_view(), name='order-create'),
    path('orders/', OrderListView.as_view(), name='order-list'),
    path('orders/<str:order_id>/', OrderDetailView.as_view(), name='order-detail'),
]
