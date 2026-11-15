from django.urls import path

from . import views as v

urlpatterns = [
    path('print/jobs', v.Jobs.as_view()),
    path('print/jobs/<int:jid>', v.JobOne.as_view()),
    path('print/agent/next', v.AgentNext.as_view()),
    path('print/agent/<int:jid>', v.AgentDone.as_view()),
]
