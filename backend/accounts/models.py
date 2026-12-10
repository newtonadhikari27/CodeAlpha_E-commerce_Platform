"""Custom user model — registration and login use EMAIL (not username)."""
from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.db import models


class UserManager(BaseUserManager):
    """User manager for email-based authentication (no username)."""

    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError('An email address is required.')
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)  # hashed, never plain-text
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', False)
        extra_fields.setdefault('is_superuser', False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('role', 'admin')

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')
        return self._create_user(email, password, **extra_fields)


class User(AbstractUser):
    """
    Store user. Required fields: name, email, password (hashed by Django),
    role, address, phone. Django's AbstractUser already provides the
    hashed `password` field, `is_active`, `date_joined`, etc.
    """

    ROLE_CHOICES = (
        ('customer', 'Customer'),
        ('admin', 'Admin'),
    )

    username = None                                   # login with email instead
    email = models.EmailField('email address', unique=True)
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20, blank=True, default='')
    address = models.TextField(blank=True, default='')
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default='customer')

    objects = UserManager()                           # email-based manager

    USERNAME_FIELD = 'email'                          # authenticate() uses email
    REQUIRED_FIELDS = ['name']                        # asked by createsuperuser

    class Meta:
        ordering = ['-date_joined']

    def __str__(self):
        return f'{self.name} <{self.email}>'

    @property
    def is_admin_role(self):
        """True for store admins (custom role, staff flag or superuser)."""
        return self.role == 'admin' or self.is_staff or self.is_superuser
