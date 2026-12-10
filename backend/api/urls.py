from django.urls import path

from .views import (AdminDashboardView, AdminOrderListView,
                    AdminOrderStatusUpdateView, AdminUserListView)

urlpatterns = [
    path('admin/dashboard/', AdminDashboardView.as_view(), name='admin-dashboard'),
    path('admin/orders/', AdminOrderListView.as_view(), name='admin-orders'),
    path('admin/orders/<int:pk>/status/', AdminOrderStatusUpdateView.as_view(),
         name='admin-order-status'),
    path('admin/users/', AdminUserListView.as_view(), name='admin-users'),
]
