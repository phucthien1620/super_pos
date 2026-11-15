from django.urls import path

from . import views as v

urlpatterns = [
    path('catalog', v.Catalog.as_view()),
    path('catalog/products', v.Products.as_view()),
    path('catalog/products/<str:pid>', v.ProductOne.as_view()),
    path('catalog/products/<str:pid>/prices', v.Prices.as_view()),
    path('catalog/products/<str:pid>/imgs', v.Imgs.as_view()),
    path('catalog/products/<str:pid>/imgs/<str:k>', v.ImgOne.as_view()),
    path('catalog/img/<str:k>', v.Img.as_view()),
    path('catalog/links', v.Links.as_view()),
    path('catalog/links/<int:lid>', v.LinkOne.as_view()),
    path('catalog/products/<str:pid>/promote', v.Promote.as_view()),
    path('catalog/tem-skip', v.TemSkip.as_view()),
    path('catalog/shelf/move', v.ShelfMove.as_view()),
    path('catalog/shelf/rename', v.ShelfRename.as_view()),
    path('catalog/products/<str:pid>/split', v.Split.as_view()),
    path('catalog/products/<str:pid>/pack', v.Pack.as_view()),
    path('catalog/products/<str:pid>/to-multi', v.ToMulti.as_view()),
    path('catalog/split/<str:no>/undo', v.SplitUndo.as_view()),
    path('catalog/merge/check', v.MergeCheck.as_view()),
    path('catalog/merge', v.MergeDo.as_view()),
    path('catalog/merge/sug', v.MergeSug.as_view()),
    path('catalog/merge/<str:no>/undo', v.MergeUndo.as_view()),
    path('catalog/cats', v.Cats.as_view()),
    path('catalog/settings/<str:key>', v.SettingOne.as_view()),
    path('inventory/adjust', v.Adjust.as_view()),
    path('inventory/rem', v.Rem.as_view()),
    path('inventory/rem-set', v.RemSet.as_view()),
]
