
from django.db import models
from django.conf import settings


class Transaction(models.Model):

    user = models.ForeignKey(
    settings.AUTH_USER_MODEL,
    on_delete=models.CASCADE,
    related_name='transactions'
)

    TRANSACTION_TYPES = [
        ('income', 'Income'),
        ('expense', 'Expense'),
    ]

    PAYMENT_METHODS = [
        ('bank', 'Bank'),
        ('mpesa', 'M-Pesa'),
        ('cash', 'Cash'),
        ('loan', 'Loan'),
    ]

    title = models.CharField(max_length=100)

    transaction_type = models.CharField(
        max_length=10,
        choices=TRANSACTION_TYPES
    )

    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    fee = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    import_key = models.CharField(max_length=64, null=True, blank=True, editable=False)

    category = models.CharField(max_length=50)

    payment_method = models.CharField(
        max_length=10,
        choices=PAYMENT_METHODS,
        default='cash'
    )

    reference = models.CharField(
        max_length=100,
        blank=True
    )

    date = models.DateField()

    description = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(fee__gte=0), name='transaction_nonnegative_fee'),
            models.UniqueConstraint(fields=['user', 'import_key'], name='unique_user_import_key'),
        ]

    def __str__(self):
        return f"{self.title} - {self.transaction_type}"

class Budget(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    category = models.CharField(max_length=50)
    month = models.DateField()
    limit = models.DecimalField(max_digits=12, decimal_places=2)

class Loan(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    lender = models.CharField(max_length=100)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    repaid = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    due_date = models.DateField()

class UserPhoto(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='photo_record')
    image = models.ImageField(upload_to='profiles/', blank=True)


ACCOUNT_METHODS = [
    ('mpesa', 'M-Pesa'),
    ('bank', 'Bank'),
    ('cash', 'Cash'),
]


class OpeningBalance(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='opening_balances')
    payment_method = models.CharField(max_length=10, choices=ACCOUNT_METHODS)
    amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['user', 'payment_method'], name='unique_user_opening_balance'),
            models.CheckConstraint(condition=models.Q(payment_method__in=['mpesa', 'bank', 'cash']), name='opening_balance_valid_method'),
        ]

    def __str__(self):
        return f'{self.get_payment_method_display()} opening balance'


class AccountTransfer(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='account_transfers')
    source = models.CharField(max_length=10, choices=ACCOUNT_METHODS)
    destination = models.CharField(max_length=10, choices=ACCOUNT_METHODS)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    date = models.DateField()
    fee = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-date', '-id']
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name='transfer_positive_amount'),
            models.CheckConstraint(condition=models.Q(fee__gte=0), name='transfer_nonnegative_fee'),
            models.CheckConstraint(condition=~models.Q(source=models.F('destination')), name='transfer_distinct_accounts'),
            models.CheckConstraint(condition=models.Q(source__in=['mpesa', 'bank', 'cash'], destination__in=['mpesa', 'bank', 'cash']), name='transfer_valid_accounts'),
        ]

    def __str__(self):
        return f'{self.get_source_display()} to {self.get_destination_display()}'


class Lending(models.Model):
    """Principal advanced to another person; not an expense."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lendings')
    borrower = models.CharField(max_length=100)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    fee = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    payment_method = models.CharField(max_length=10, choices=ACCOUNT_METHODS)
    date = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    note = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ['-date', '-id']
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0, fee__gte=0), name='lending_valid_amounts'),
            models.CheckConstraint(condition=models.Q(due_date__isnull=True) | models.Q(due_date__gte=models.F('date')), name='lending_valid_due_date'),
            models.CheckConstraint(condition=models.Q(payment_method__in=['bank', 'mpesa', 'cash']), name='lending_valid_account'),
        ]

    def __str__(self):
        return self.borrower


class LendingRepayment(models.Model):
    lending = models.ForeignKey(Lending, on_delete=models.CASCADE, related_name='repayments')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    fee = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    payment_method = models.CharField(max_length=10, choices=ACCOUNT_METHODS)
    date = models.DateField()
    note = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ['date', 'id']
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0, fee__gte=0), name='repayment_valid_amounts'),
            models.CheckConstraint(condition=models.Q(payment_method__in=['bank', 'mpesa', 'cash']), name='repayment_valid_account'),
        ]
