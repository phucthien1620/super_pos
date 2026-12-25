from django.urls import path

from . import views as v

urlpatterns = [path('books', v.Book.as_view()), path('books/find', v.BookFind.as_view()), path('books.xlsx', v.BookXlsx.as_view()),
               path('books/recons', v.Recons.as_view()), path('books/recons/xlsx', v.Dc1Xlsx.as_view()),
               path('books/recons/<str:kind>/<str:pid>/<str:what>', v.Dc1.as_view()),
               path('books/roles/<str:cid>', v.Dc1Roles.as_view()), path('books/roles/<str:cid>/xlsx', v.Dc1Roles.as_view()), path('books/recons/<str:kind>/<str:pid>', v.Recons.as_view())]
