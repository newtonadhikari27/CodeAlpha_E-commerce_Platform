"""Serializers used only by the admin endpoints."""
from rest_framework import serializers

from orders.models import Order


class AdminOrderStatusSerializer(serializers.ModelSerializer):
    """Allows admins to change order_status (and payment_status)."""

    class Meta:
        model = Order
        fields = ("order_status", "payment_status")

    def validate_order_status(self, value):
        valid = [choice[0] for choice in Order.ORDER_STATUS_CHOICES]
        if value not in valid:
            raise serializers.ValidationError(f"Order status must be one of: {', '.join(valid)}.")
        return value

    def validate_payment_status(self, value):
        valid = [choice[0] for choice in Order.PAYMENT_STATUS_CHOICES]
        if value not in valid:
            raise serializers.ValidationError(f"Payment status must be one of: {', '.join(valid)}.")
        return value


class UserOverviewSerializer(serializers.Serializer):
    """Read-only overview of a user account for the admin panel."""

    id = serializers.IntegerField(read_only=True)
    name = serializers.CharField()
    email = serializers.EmailField()
    phone = serializers.CharField()
    role = serializers.CharField()
    date_joined = serializers.DateTimeField()
    orders_count = serializers.IntegerField()
