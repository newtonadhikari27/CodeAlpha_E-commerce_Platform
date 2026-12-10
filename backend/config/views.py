"""Serve the vanilla-JS frontend directly from Django (development convenience).

With this view the whole store runs on a single origin — open
http://127.0.0.1:8000/ and Django serves index.html, css/, js/ and the
pages, right next to the API at /api/.
"""
import mimetypes
import os

from django.conf import settings
from django.http import FileResponse, Http404
from django.views.decorators.http import require_GET

HTML_EXTENSIONS = ('.html',)


def _resolve(request_path):
    """Map a URL path to a real file inside FRONTEND_DIR (path-traversal safe)."""
    root = str(settings.FRONTEND_DIR)
    full_path = os.path.normpath(os.path.join(root, request_path))
    if not full_path.startswith(root):
        raise Http404()
    return full_path


@require_GET
def frontend(request, path=''):
    """Serve static frontend files; friendly '/page' -> '/page.html' mapping."""
    full_path = _resolve(path)

    if path == '':
        full_path = os.path.join(str(settings.FRONTEND_DIR), 'index.html')
    elif os.path.isdir(full_path):
        full_path = os.path.join(full_path, 'index.html')
    elif not os.path.isfile(full_path):
        candidate = full_path + '.html'
        if os.path.isfile(candidate):
            full_path = candidate

    if not os.path.isfile(full_path):
        raise Http404()

    content_type, _ = mimetypes.guess_type(full_path)
    return FileResponse(
        open(full_path, 'rb'),
        content_type=content_type or 'application/octet-stream',
    )
