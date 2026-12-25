from django.urls import path

from . import views as v

urlpatterns = [
    path('svc/sc', v.Scs.as_view()),
    path('svc/look', v.Look.as_view()),
    path('svc/sc/<str:no>/step', v.Step.as_view()),
    path('svc/sc/<str:no>/tra', v.Tra.as_view()),
    path('svc/sc/<str:no>/tem', v.Tem.as_view()),
    path('svc/sc/<str:no>/photo', v.Photo.as_view()),
    path('svc/sc/<str:no>/keep', v.Keep.as_view()),
    path('svc/photo/<int:pid>', v.PhotoOne.as_view()),
    path('svc/photo-cfg', v.PhotoCfg.as_view()),
    path('svc/ext', v.Ext.as_view()),
    path('svc/doi-cho', v.DoiCho.as_view()),
    path('svc/c6', v.C6.as_view()),
    path('svc/kiem', v.Kiem.as_view()),
    path('svc/sc/<str:no>/doi', v.Doi.as_view()),
    path('svc/sc/<str:no>/lh', v.Lh.as_view()),
    path('svc/sc/<str:no>/sdt', v.Sdt.as_view()),  # DV-15
    path('svc/sc/<str:no>/bo', v.Bo.as_view()),
    path('svc/sc/<str:no>/xl', v.Xl.as_view()),
]
