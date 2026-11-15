from django.urls import path

from . import views as v

urlpatterns = [
    path('reports/sales', v.Sales.as_view()),
    path('reports/items', v.Items.as_view()),
    path('reports/slow', v.Slow.as_view()),
    path('reports/debts', v.Debts.as_view()),
    path('reports/overview', v.Overview.as_view()),
    path('reports/buy', v.Buy.as_view()),
    path('reports/xlsx', v.Xlsx.as_view()),
    path('reports/sup', v.Sup.as_view()),
    path('reports/svc', v.Svc.as_view()),
]
