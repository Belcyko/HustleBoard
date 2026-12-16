from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import Transaction, UserPhoto

User = get_user_model()


def nonnegative_fee(value):
    if value < 0:
        raise serializers.ValidationError('Fee cannot be negative.')
    return value


class TransactionSerializer(serializers.ModelSerializer):
    validate_fee = staticmethod(nonnegative_fee)
    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError('Enter a positive amount.')
        return value

    class Meta:
        model = Transaction
        fields = [
            'id',
            'title',
            'transaction_type',
            'amount',
            'fee',
            'category',
            'payment_method',
            'reference',
            'date',
            'description',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True,
        min_length=8
    )

    class Meta:
        model = User
        fields = ['username', 'email', 'password']

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)

class ProfileSerializer(serializers.ModelSerializer):
    photo = serializers.SerializerMethodField()
    image = serializers.ImageField(write_only=True, required=False)
    remove_photo = serializers.BooleanField(write_only=True, required=False)

    def get_photo(self, user):
        record = UserPhoto.objects.filter(user=user).first()
        return self.context['request'].build_absolute_uri(record.image.url) if record and record.image else None

    def validate_image(self, image):
        if image.size > 5 * 1024 * 1024 or image.image.format not in ('JPEG', 'PNG', 'WEBP'):
            raise serializers.ValidationError('Choose a JPEG, PNG or WebP image under 5 MB.')
        return image

    def update(self, instance, validated_data):
        image = validated_data.pop('image', None)
        remove = validated_data.pop('remove_photo', False)
        user = super().update(instance, validated_data)
        if image or remove:
            record, _ = UserPhoto.objects.get_or_create(user=user)
            if record.image:
                record.image.delete(save=False)
            record.image = image if image else ''
            record.save()
        return user

    class Meta:
        model = User
        fields = [
            'username',
            'email',
            'first_name',
            'last_name',
            'date_joined', 'photo', 'image', 'remove_photo',
        ]
        read_only_fields = ['username', 'date_joined']


    
from .models import Budget, Loan

class BudgetSerializer(serializers.ModelSerializer):
    class Meta:
        model = Budget
        fields = ['id', 'category', 'month', 'limit']

    def validate_month(self, value):
        # Budgets represent calendar months, so store the first day consistently.
        return value.replace(day=1)

    def validate_limit(self, value):
        if value <= 0:
            raise serializers.ValidationError('Enter a positive limit.')
        return value

class LoanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Loan
        fields = ['id', 'lender', 'amount', 'repaid', 'due_date']

    def validate(self, data):
        amount = data.get('amount', getattr(self.instance, 'amount', 0))
        repaid = data.get('repaid', getattr(self.instance, 'repaid', 0))
        if amount <= 0 or repaid < 0 or repaid > amount:
            raise serializers.ValidationError('Repayment must be between zero and the positive loan amount.')
        return data


from .models import OpeningBalance, AccountTransfer


class OpeningBalanceSerializer(serializers.ModelSerializer):
    class Meta:
        model = OpeningBalance
        fields = ['id', 'payment_method', 'amount']
        read_only_fields = ['id']

    def validate_payment_method(self, value):
        if self.instance and value != self.instance.payment_method:
            raise serializers.ValidationError('An existing opening balance must stay with its account.')
        user = self.context['request'].user
        existing = OpeningBalance.objects.filter(user=user, payment_method=value)
        if self.instance:
            existing = existing.exclude(pk=self.instance.pk)
        if existing.exists():
            raise serializers.ValidationError('An opening balance already exists for this account. Edit it instead.')
        return value


class AccountTransferSerializer(serializers.ModelSerializer):
    validate_fee = staticmethod(nonnegative_fee)
    class Meta:
        model = AccountTransfer
        fields = ['id', 'source', 'destination', 'amount', 'fee', 'date', 'note', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError('Enter a positive transfer amount.')
        return value

    def validate(self, data):
        source = data.get('source', getattr(self.instance, 'source', None))
        destination = data.get('destination', getattr(self.instance, 'destination', None))
        if source == destination:
            raise serializers.ValidationError({'destination': 'Choose a different destination account.'})
        return data


from .models import Lending, LendingRepayment
from django.db.models import Sum


class LendingRepaymentSerializer(serializers.ModelSerializer):
    validate_fee = staticmethod(nonnegative_fee)

    class Meta:
        model = LendingRepayment
        fields = ['id', 'lending', 'amount', 'fee', 'payment_method', 'date', 'note']
        read_only_fields = ['id']

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get('request')
        fields['lending'].queryset = Lending.objects.filter(user=request.user) if request and request.user.is_authenticated else Lending.objects.none()
        return fields

    def validate(self, data):
        lending = data.get('lending', getattr(self.instance, 'lending', None))
        amount = data.get('amount', getattr(self.instance, 'amount', 0))
        date = data.get('date', getattr(self.instance, 'date', None))
        if self.instance and lending.pk != self.instance.lending_id:
            raise serializers.ValidationError({'lending': 'Repayment must stay with its original loan.'})
        if amount <= 0:
            raise serializers.ValidationError({'amount': 'Enter a positive repayment.'})
        if date < lending.date:
            raise serializers.ValidationError({'date': 'Repayment cannot precede lending.'})
        others = lending.repayments.exclude(pk=self.instance.pk) if self.instance else lending.repayments.all()
        paid = others.aggregate(total=Sum('amount'))['total'] or 0
        if paid + amount > lending.amount:
            raise serializers.ValidationError({'amount': 'Repayment exceeds remaining principal. Record any interest separately as income.'})
        return data


class LendingSerializer(serializers.ModelSerializer):
    repayments = LendingRepaymentSerializer(many=True, read_only=True)
    validate_fee = staticmethod(nonnegative_fee)

    class Meta:
        model = Lending
        fields = ['id', 'borrower', 'amount', 'fee', 'payment_method', 'date', 'due_date', 'note', 'repayments']
        read_only_fields = ['id', 'repayments']

    def validate(self, data):
        amount = data.get('amount', getattr(self.instance, 'amount', 0))
        date = data.get('date', getattr(self.instance, 'date', None))
        due = data.get('due_date', getattr(self.instance, 'due_date', None))
        if amount <= 0:
            raise serializers.ValidationError({'amount': 'Enter a positive principal.'})
        if due and due < date:
            raise serializers.ValidationError({'due_date': 'Due date cannot precede lending.'})
        if self.instance:
            paid = self.instance.repayments.aggregate(total=Sum('amount'))['total'] or 0
            if amount < paid:
                raise serializers.ValidationError({'amount': 'Principal cannot be less than repayments recorded.'})
            if self.instance.repayments.filter(date__lt=date).exists():
                raise serializers.ValidationError({'date': 'Lending date cannot be later than a recorded repayment.'})
        return data
