"""Authentication endpoints: register, login, logout and profile."""
from django.contrib.auth import authenticate, logout as django_logout
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User
from .serializers import ProfileSerializer, RegisterSerializer


def _token_response(user, status_code=status.HTTP_200_OK):
    """Build the standard login/register response: JWT pair + user data."""
    refresh = RefreshToken.for_user(user)
    return Response(
        {
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': ProfileSerializer(user, context={'request': None}).data,
        },
        status=status_code,
    )


class RegisterView(generics.CreateAPIView):
    """POST /api/auth/register/ — create an account (auto-logged-in)."""

    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return _token_response(user, status.HTTP_201_CREATED)


class LoginView(APIView):
    """POST /api/auth/login/ — exchange email + password for a JWT pair."""

    permission_classes = [AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        password = request.data.get('password') or ''

        if not email or not password:
            return Response(
                {'detail': 'Email and password are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = authenticate(request, username=email, password=password)
        if user is None:
            # Deliberately vague: do not reveal whether the email exists.
            return Response(
                {'detail': 'Invalid email or password.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return _token_response(user)


class LogoutView(APIView):
    """POST /api/auth/logout/ — blacklist the refresh token (server-side logout)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh = request.data.get('refresh')
        if refresh:
            try:
                RefreshToken(refresh).blacklist()
            except TokenError:
                pass  # already invalid/blacklisted — logging out anyway
        django_logout(request)  # clears session cookie if one exists
        return Response({'detail': 'Logged out successfully.'})


class ProfileView(APIView):
    """GET / PUT / PATCH /api/auth/profile/ — view and update own profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            ProfileSerializer(request.user, context={'request': request}).data)

    def put(self, request):
        return self._update(request, partial=False)

    def patch(self, request):
        return self._update(request, partial=True)

    def _update(self, request, partial):
        serializer = ProfileSerializer(
            request.user,
            data=request.data,
            partial=partial,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
