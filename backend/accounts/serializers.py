"""Serializers for registration, login and profile management."""
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import User


class RegisterSerializer(serializers.ModelSerializer):
    """Creates a new customer account. Password is write-only + validated."""

    password = serializers.CharField(
        write_only=True,
        min_length=8,
        trim_whitespace=False,
        style={'input_type': 'password'},
    )

    class Meta:
        model = User
        fields = ('id', 'name', 'email', 'phone', 'address', 'password')
        read_only_fields = ('id',)

    def validate_email(self, value):
        return value.strip().lower()

    def validate_password(self, value):
        validate_password(value)          # Django's strength validators
        return value

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)       # never store plain-text passwords
        user.save()
        return user


class ProfileSerializer(serializers.ModelSerializer):
    """Read/update the logged-in user's profile (also returned at login)."""

    email = serializers.EmailField(read_only=True)
    role = serializers.CharField(read_only=True)
    is_superuser = serializers.BooleanField(read_only=True)
    current_password = serializers.CharField(
        write_only=True, required=False, trim_whitespace=False)
    new_password = serializers.CharField(
        write_only=True, required=False, min_length=8, trim_whitespace=False)

    class Meta:
        model = User
        fields = (
            'id', 'name', 'email', 'phone', 'address', 'role',
            'is_superuser', 'date_joined', 'current_password', 'new_password',
        )
        read_only_fields = ('id', 'date_joined')

    def validate(self, attrs):
        new_password = attrs.get('new_password')
        if new_password:
            validate_password(new_password)
        return attrs

    def update(self, instance, validated_data):
        new_password = validated_data.pop('new_password', None)
        current_password = validated_data.pop('current_password', None)

        if new_password:
            # Changing a password requires knowing the current one.
            if not instance.check_password(current_password or ''):
                raise serializers.ValidationError(
                    {'current_password': 'Current password is incorrect.'})
            instance.set_password(new_password)

        instance = super().update(instance, validated_data)
        if new_password:
            instance.save(update_fields=['password'])
        return instance
