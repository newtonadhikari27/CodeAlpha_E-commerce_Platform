"""Serializers for categories and products (read + admin write)."""
from rest_framework import serializers

from .models import Category, Product


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ('id', 'name', 'description', 'product_count')

    def get_product_count(self, obj):
        return obj.products.count()


class ProductSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(), allow_null=True, required=False)
    category_name = serializers.SerializerMethodField()
    in_stock = serializers.BooleanField(read_only=True)
    image = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = Product
        fields = (
            'id', 'name', 'description', 'price', 'image',
            'category', 'category_name', 'stock', 'rating',
            'is_featured', 'in_stock', 'created_at',
        )
        read_only_fields = ('created_at',)

    def get_category_name(self, obj):
        return obj.category.name if obj.category else None

    def to_representation(self, instance):
        """Return an absolute image URL so the frontend can render it anywhere."""
        data = super().to_representation(instance)
        request = self.context.get('request')
        if instance.image:
            data['image'] = (
                request.build_absolute_uri(instance.image.url)
                if request else instance.image.url
            )
        else:
            data['image'] = None
        return data

    def validate_price(self, value):
        if value <= 0:
            raise serializers.ValidationError('Price must be greater than zero.')
        return value

    def validate_rating(self, value):
        if not (0 <= value <= 5):
            raise serializers.ValidationError('Rating must be between 0 and 5.')
        return value

    def validate_stock(self, value):
        if value < 0:
            raise serializers.ValidationError('Stock cannot be negative.')
        return value
