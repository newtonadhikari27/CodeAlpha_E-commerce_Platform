"""Shared DRF permissions used across the apps."""
from rest_framework.permissions import SAFE_METHODS, BasePermission


def is_admin_user(user):
    """Central check: custom admin role OR Django staff/superuser."""
    return bool(
        user
        and user.is_authenticated
        and (user.role == 'admin' or user.is_staff or user.is_superuser)
    )


class IsAdminRole(BasePermission):
    """Allow ONLY admin users — used by /api/admin/* endpoints."""

    message = 'Only store administrators can perform this action.'

    def has_permission(self, request, view):
        return is_admin_user(request.user)


class IsAdminOrReadOnly(BasePermission):
    """Anyone can READ (products/categories); only admins can WRITE."""

    message = 'Only store administrators can create, edit or delete products.'

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return is_admin_user(request.user)
