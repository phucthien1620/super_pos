from django.urls import path

from . import views as v

urlpatterns = [
    path('docs', v.Docs.as_view()),
    path('docs/tel', v.Tel.as_view()),
    path('docs/<str:no>/version', v.Version.as_view()),
    path('docs/<str:no>/edit', v.Edit.as_view()),
    path('docs/<str:no>/act', v.Act.as_view()),
    path('docs/<str:no>/tmp', v.ToLines.as_view()),
]
