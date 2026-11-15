from django.apps import AppConfig


class BooksConfig(AppConfig):
    name = 'books'

    def ready(self):
        from . import recon  # noqa: F401  (Lát E · E-4: khoá kỳ đã chốt khi ghi sổ nợ)
