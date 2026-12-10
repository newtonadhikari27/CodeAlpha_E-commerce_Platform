"""Order serializers — include items and status tracking info."""
from rest_framework import serializers

from .models import Order, OrderItem


class OrderItemSerializer(serializers.ModelSerializer):
    product = serializers.IntegerField(source='product_id', read_only=True)
    product_image = serializers.SerializerMethodField()
    subtotal = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = ('id', 'product', 'product_name', 'product_image',
                  'quantity', 'price', 'subtotal')

    def get_product_image(self, obj):
        if obj.product and obj.product.image:
            request = self.context.get('request')
            return (request.build_absolute_uri(obj.product.image.url)
                    if request else obj.product.image.url)
        return None

    def get_subtotal(self, obj):
        return float(obj.subtotal)


class OrderSerializer(serializers.ModelSerializer):
    """User-facing order representation with all items."""
    items = OrderItemSerializer(many=True, read_only=True)
    total_amount = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = (
            'id', 'unique_order_id', 'shipping_name', 'shipping_email',
            'shipping_address', 'phone', 'total_amount', 'payment_method',
            'payment_status', 'order_status', 'created_at', 'items',
        )

    def get_total_amount(self, obj):
        return float(obj.total_amount)


class AdminOrderSerializer(OrderSerializer):
    """Adds customer info for the admin panel."""
    user_name = serializers.CharField(source='user.name', read_only=True)
    user_email = serializers.EmailField(source='user.email', read_only=True)

    class Meta(OrderSerializer.Meta):
        fields = OrderSerializer.Meta.fields + ('user_name', 'user_email')


class OrderCreateSerializer(serializers.Serializer):
    """Validates checkout form data (the cart itself provides the products)."""
    shipping_name = serializers.CharField(max_length=120, trim_whitespace=True)
    shipping_email = serializers.EmailField()
    shipping_address = serializers.CharField(min_length=10, trim_whitespace=True)
    phone = serializers.CharField(max_length=20)
    payment_method = serializers.ChoiceField(
        choices=Order.PAYMENT_METHOD_CHOICES, default='COD')
