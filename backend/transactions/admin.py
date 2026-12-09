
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
