from django.urls import path

from . import auth, backup, drafts, mm, sd

urlpatterns = [
    path('auth/users', auth.Users.as_view()),
    path('auth/pin', auth.Pin.as_view()),
    path('auth/refresh', auth.Refresh.as_view()),
    path('auth/logout', auth.Logout.as_view()),
    path('auth/me', auth.Me.as_view()),
    path('auth/pin/change', auth.ChangePin.as_view()),
    path('auth/unlock', auth.Unlock.as_view()),
    path('auth/approve', auth.Approve.as_view()),
    path('auth/staff', auth.Staff.as_view()),
    path('auth/wage', auth.Wage.as_view()),
    path('auth/staff/<int:uid>', auth.StaffOne.as_view()),
    path('system/backup', backup.Backup.as_view()),
    path('system/backups', backup.Backups.as_view()),
    path('system/backups/download', backup.Download.as_view()),
    path('system/reset', backup.Reset.as_view()),
    path('drafts', drafts.Drafts.as_view()),
    path('mm/sync', mm.Sync.as_view()),
    path('mm/grab', mm.Grab.as_view()),
    path('mm/send', mm.Send.as_view()),
    path('mm/send/<int:oid>', mm.Send.as_view()),
    path('mm/take/<int:oid>', mm.Take.as_view()),
    path('mm/back/<int:oid>', mm.Back.as_view()),
    path('sd/cat', sd.Cat.as_view()),
    path('sd/orders', sd.Orders.as_view()),
    path('sd/draft', sd.DraftMine.as_view()),
    path('mm/req', mm.Req.as_view()),
    path('mm/req/<int:rid>', mm.ReqOne.as_view()),
    path('drafts/<str:did>', drafts.DraftOne.as_view()),
]
