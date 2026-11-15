from django.urls import path

from . import views as v

urlpatterns = [
    path('cash', v.State.as_view()),
    path('cash/ck/<str:no>', v.Ck.as_view()),
    path('cash/book', v.Book.as_view()),  # F1 Sổ quỹ
    path('cash/book/xlsx', v.BookXlsx.as_view()),
    path('cash/move', v.Move.as_view()),
]
