from django.urls import include, path

urlpatterns = [path('api/v1/', include('core.urls')), path('api/v1/', include('catalog.urls')),
               path('api/v1/', include('sales.urls')), path('api/v1/', include('purchase.urls')),
               path('api/v1/', include('quotes.urls')), path('api/v1/', include('imports.urls')),
               path('api/v1/', include('cash.urls')), path('api/v1/', include('books.urls')),
               path('api/v1/', include('printing.urls')), path('api/v1/', include('stock.urls')),
               path('api/v1/', include('svc.urls')),
               path('api/v1/', include('reports.urls'))]
