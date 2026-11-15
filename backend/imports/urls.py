from django.urls import path

from . import views as v

urlpatterns = [
    path('imports/template/<str:kind>', v.Template.as_view()),
    path('imports/export/<str:kind>', v.Export.as_view()),
    path('imports', v.Lots.as_view()),
    path('imports/<int:pk>/commit', v.Commit.as_view()),
    path('imports/<int:pk>/check', v.Recheck.as_view()),
    path('imports/<int:pk>/undo', v.Undo.as_view()),
    path('imports/<int:pk>/map', v.Map.as_view()),
    path('imports/<int:pk>/file', v.Original.as_view()),
    path('imports/<int:pk>/errors', v.Errors.as_view()),
]
