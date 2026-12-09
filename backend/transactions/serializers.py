from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import Transaction, UserPhoto

User = get_user_model()


class TransactionSerializer(serializers.ModelSerializer):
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
