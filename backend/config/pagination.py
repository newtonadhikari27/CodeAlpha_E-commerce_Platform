"""Shared DRF pagination for the whole project."""
from rest_framework.pagination import PageNumberPagination


class StandardResultsSetPagination(PageNumberPagination):
    """12 items per page; clients may override with ?page_size=N (max 60)."""
    page_size = 12
    page_size_query_param = 'page_size'
    max_page_size = 60
