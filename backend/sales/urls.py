from django.urls import path

from . import views as v

urlpatterns = [
    path('sales/customers', v.Customers.as_view()),
    path('sales/customers/<str:cid>', v.CustomerOne.as_view()),
    path('sales/customers/<str:cid>/owed', v.Owed.as_view()),
    path('sales/customers/<str:cid>/card', v.Card.as_view()),
    path('sales/customers/<str:cid>/roles', v.Roles.as_view()),
    path('sales/customers/<str:cid>/pick', v.Pick.as_view()),
    path('sales/hh', v.Hh.as_view()),
    path('sales/hh/pay', v.HhPay.as_view()),
    path('sales/offset', v.Offset.as_view()),
    path('sales/merge', v.Merge.as_view()),
    path('sales/invoices', v.Invoices.as_view()),
    path('sales/returns', v.Returns.as_view()),
    path('sales/receipts', v.Receipts.as_view()),
    path('sales/adjs', v.Adjs.as_view()),
    path('sales/ships', v.Ships.as_view()),
    path('sales/ships/nop', v.ShipNop.as_view()),
    path('sales/drivers', v.Drivers.as_view()),
    path('sales/drivers/<str:did>', v.DriverOne.as_view()),
    path('sales/work', v.Works.as_view()),
    path('sales/work/pay', v.WorkPay.as_view()),
    path('sales/work/<int:wid>', v.WorkOne.as_view()),
    path('sales/partners', v.Partners.as_view()),
    path('sales/shorts', v.Shorts.as_view()),
    path('sales/shorts/<int:sid>', v.ShortOne.as_view()),
]
