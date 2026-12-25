from django.urls import path

from . import views as v

urlpatterns = [  # Kho K1
    path('stock/audits', v.Audits.as_view()),
    path('stock/audits/<str:no>', v.AuditOne.as_view()),
    path('stock/audits/<str:no>/count', v.AuditCount.as_view()),
    path('stock/audits/<str:no>/done', v.AuditDone.as_view()),
    path('stock/audits/<str:no>/act', v.AuditAct.as_view()),
    path('stock/ncc', v.Ncc.as_view()),
    path('stock/xh', v.Xh.as_view()),
    path('stock/xh/<str:no>/undo', v.XhUndo.as_view()),
    path('stock/card', v.Card.as_view()),
    path('stock/overview', v.Overview.as_view()),
]
