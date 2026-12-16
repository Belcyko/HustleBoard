
from rest_framework.routers import DefaultRouter
from .views import TransactionViewSet, BudgetViewSet, LoanViewSet, OpeningBalanceViewSet, AccountTransferViewSet, LendingViewSet, LendingRepaymentViewSet

router = DefaultRouter()
router.register(r'transactions', TransactionViewSet, basename='transaction')

router.register(r"budgets", BudgetViewSet, basename="budget")
router.register(r"loans", LoanViewSet, basename="loan")
router.register(r"opening-balances", OpeningBalanceViewSet, basename="opening-balance")
router.register(r"transfers", AccountTransferViewSet, basename="account-transfer")
router.register(r"lendings", LendingViewSet, basename="lending")
router.register(r"lending-repayments", LendingRepaymentViewSet, basename="lending-repayment")
urlpatterns = router.urls
