
from rest_framework.routers import DefaultRouter
from .views import TransactionViewSet, BudgetViewSet, LoanViewSet

router = DefaultRouter()
router.register(r'transactions', TransactionViewSet, basename='transaction')

router.register(r"budgets", BudgetViewSet, basename="budget")
router.register(r"loans", LoanViewSet, basename="loan")
urlpatterns = router.urls
