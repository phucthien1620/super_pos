from django.urls import path

from . import views as v

urlpatterns = [path('books', v.Book.as_view()), path('books.xlsx', v.BookXlsx.as_view()),
               path('books/recons', v.Recons.as_view()), path('books/recons/<str:kind>/<str:pid>', v.Recons.as_view())]
