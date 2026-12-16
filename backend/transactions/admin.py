
from django.contrib import admin
from .models import Transaction


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):

    list_display = (
        'title',
        'transaction_type',
        'amount',
        'category',
        'payment_method',
        'reference',
        'date',
    )

    list_filter = (
        'transaction_type',
        'payment_method',
        'category',
        'date',
    )

    search_fields = (
        'title',
        'category',
        'reference',
        'description',
    )

    ordering = ('-date',)


from .models import OpeningBalance, AccountTransfer

@admin.register(OpeningBalance)
class OpeningBalanceAdmin(admin.ModelAdmin):
    list_display = ('user', 'payment_method', 'amount')
    list_filter = ('payment_method',)

@admin.register(AccountTransfer)
class AccountTransferAdmin(admin.ModelAdmin):
    list_display = ('user', 'source', 'destination', 'amount', 'date')
    list_filter = ('source', 'destination', 'date')

from .models import Lending, LendingRepayment
admin.site.register(Lending)
admin.site.register(LendingRepayment)
