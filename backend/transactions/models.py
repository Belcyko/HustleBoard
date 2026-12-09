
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
