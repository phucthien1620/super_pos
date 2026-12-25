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
    path('reports/go', v.Go.as_view()),  # LV-C3
    path('reports/pins', v.Pins.as_view()),  # R3
    path('reports/detail', v.Detail.as_view()),
    path('reports/bdetail', v.Bdetail.as_view()),  # R3 đợt 2
    path('reports/km', v.Km.as_view()),  # KM-1 đợt 2 hiệu quả bộ KM
    path('reports/ud', v.Ud.as_view()),  # UD-1 đợt 3 Báo cáo › Ưu đãi
    path('reports/prio', v.Prio.as_view()),  # UT-1 C4b hàng có cờ ưu tiên
]
