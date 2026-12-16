from rest_framework import viewsets, generics
from rest_framework.permissions import IsAuthenticated, AllowAny

from .models import Transaction
from .serializers import TransactionSerializer, RegisterSerializer, ProfileSerializer


from .statements import StatementActions


class TransactionViewSet(StatementActions, viewsets.ModelViewSet):
    serializer_class = TransactionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Transaction.objects.filter(
            user=self.request.user
        ).order_by('-date')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = ProfileSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
from .models import Budget, Loan
from .serializers import BudgetSerializer, LoanSerializer

class BudgetViewSet(viewsets.ModelViewSet):
    serializer_class = BudgetSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Budget.objects.filter(user=self.request.user).order_by('-month')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

class LoanViewSet(viewsets.ModelViewSet):
    serializer_class = LoanSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Loan.objects.filter(user=self.request.user).order_by('due_date')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


from django.db import IntegrityError
from rest_framework.exceptions import ValidationError
from .models import OpeningBalance, AccountTransfer
from .serializers import OpeningBalanceSerializer, AccountTransferSerializer


class OpeningBalanceViewSet(viewsets.ModelViewSet):
    serializer_class = OpeningBalanceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return OpeningBalance.objects.filter(user=self.request.user).order_by('payment_method')

    def perform_create(self, serializer):
        try:
            serializer.save(user=self.request.user)
        except IntegrityError:
            raise ValidationError({'payment_method': 'An opening balance already exists. Refresh and edit it instead.'})


class AccountTransferViewSet(viewsets.ModelViewSet):
    serializer_class = AccountTransferSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return AccountTransfer.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


from django.db import transaction
from .models import Lending, LendingRepayment
from .serializers import LendingSerializer, LendingRepaymentSerializer


class LendingViewSet(viewsets.ModelViewSet):
    serializer_class = LendingSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Lending.objects.filter(user=self.request.user).prefetch_related('repayments')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        Lending.objects.select_for_update().filter(user=request.user, pk=kwargs['pk']).first()
        return super().update(request, *args, **kwargs)

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        lending = Lending.objects.select_for_update().filter(user=request.user, pk=kwargs['pk']).first()
        if lending and lending.repayments.exists():
            raise ValidationError('Delete the recorded repayments before deleting the lending record.')
        return super().destroy(request, *args, **kwargs)


class LendingRepaymentViewSet(viewsets.ModelViewSet):
    serializer_class = LendingRepaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return LendingRepayment.objects.filter(lending__user=self.request.user)

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        try:
            Lending.objects.select_for_update().filter(user=request.user, pk=request.data.get('lending')).first()
        except (ValueError, TypeError):
            raise ValidationError({'lending': 'Choose a valid lending record.'})
        return super().create(request, *args, **kwargs)

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        obj = self.get_object()
        Lending.objects.select_for_update().filter(pk=obj.lending_id).first()
        return super().update(request, *args, **kwargs)

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        Lending.objects.select_for_update().filter(pk=obj.lending_id).first()
        return super().destroy(request, *args, **kwargs)
