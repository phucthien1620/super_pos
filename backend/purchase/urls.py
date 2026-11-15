from django.urls import path

from . import views as v

urlpatterns = [
    path('purchase', v.State.as_view()),
    path('purchase/suppliers', v.Suppliers.as_view()),
    path('purchase/suppliers/<str:sid>', v.SupplierOne.as_view()),
    path('purchase/suppliers/<str:sid>/ledger', v.Ledger.as_view()),
    path('purchase/receipts', v.Receipts.as_view()),
    path('purchase/receipts/<str:no>/sup', v.Assign.as_view()),
    path('purchase/receipts/<str:no>/dcn', v.Dcn.as_view()),  # MH-9C6
    path('purchase/need/drop', v.NeedDrop.as_view()),  # MH-10
    path('purchase/pays', v.Pays.as_view()),
    path('purchase/adjs', v.Adjs.as_view()),
    path('purchase/cks', v.Cks.as_view()),
    path('purchase/cks/<int:pid>', v.CkOne.as_view()),
    path('purchase/cks/<int:pid>/close', v.CkClose.as_view()),
    path('purchase/returns', v.Returns.as_view()),
    path('purchase/tns', v.Tns.as_view()),
    path('purchase/tns/<str:no>', v.TnOne.as_view()),
    path('purchase/orders', v.Orders.as_view()),
    path('purchase/orders/<str:no>', v.OrderOne.as_view()),
    path('purchase/orders/<str:no>/xe', v.OrderXe.as_view()),
    path('purchase/board/<str:key>', v.BoardOne.as_view()),
    path('purchase/asks', v.Asks.as_view()),  # KH khách hỏi · chưa có
    path('purchase/asks/remind', v.AskRemind.as_view()),
    path('purchase/asks/ev/<int:eid>', v.AskEvOne.as_view()),
    path('purchase/asks/<int:aid>', v.AskOne.as_view()),
    path('purchase/asks/<int:aid>/act', v.AskAct.as_view()),
    path('purchase/counts', v.Counts.as_view()),
    path('purchase/counts/act', v.CountAct.as_view()),
]
