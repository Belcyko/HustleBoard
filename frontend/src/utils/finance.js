export const accountMethods = [
    { key: 'mpesa', label: 'M-Pesa', icon: 'bi-phone', color: 'mpesa' },
    { key: 'bank', label: 'Bank', icon: 'bi-bank', color: 'bank' },
    { key: 'cash', label: 'Cash', icon: 'bi-cash-stack', color: 'cash' },
];

export const paymentMethods = [...accountMethods, { key: 'loan', label: 'Loan-tagged', icon: 'bi-journal-text', color: 'loan' }];
export const methodLabel = key => paymentMethods.find(method => method.key === key)?.label || key;
export const toCents = amount => Math.round(Number(amount || 0) * 100);
export const money = cents => (cents < 0 ? '−' : '') + 'KSh ' + (Math.abs(cents) / 100).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const amountText = cents => (cents < 0 ? '−' : '') + (Math.abs(cents) / 100).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function todayLocal() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dateLabel(date) {
    if (!date) return '';
    return new Date(date + 'T12:00:00').toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Each movement appears once. Principal and service fees are never conflated.
export function ledgerEntries(transactions = [], transfers = [], lendings = []) {
    const entries = [];
    function fee(row, account, id, title) {
        if (toCents(row.fee) > 0) {
            entries.push({id: id + '-fee', title: 'Fee · ' + title, date: row.date,
                payment_method: account, transaction_type: 'expense', amount: row.fee,
                category: 'Transaction fees', reference: row.reference || '', description: '', generated: true});
        }
    }
    for (const row of transactions) {
        entries.push({...row, id: 'transaction-' + row.id, fee: 0});
        fee(row, row.payment_method, 'transaction-' + row.id, row.title);
    }
    for (const row of transfers) {
        const title = methodLabel(row.source) + ' → ' + methodLabel(row.destination);
        const base = {title, date: row.date, amount: row.amount, category: 'Account transfer', description: row.note || '', generated: true};
        entries.push({...base, id: 'transfer-' + row.id + '-out', payment_method: row.source, transaction_type: 'transfer_out'});
        entries.push({...base, id: 'transfer-' + row.id + '-in', payment_method: row.destination, transaction_type: 'transfer_in'});
        fee(row, row.source, 'transfer-' + row.id, title);
    }
    for (const row of lendings) {
        entries.push({id: 'lending-' + row.id, title: 'Lent to ' + row.borrower, date: row.date,
            payment_method: row.payment_method, transaction_type: 'lent', amount: row.amount,
            category: 'Money lent', description: row.note || '', generated: true});
        fee(row, row.payment_method, 'lending-' + row.id, 'Lent to ' + row.borrower);
        for (const repayment of row.repayments || []) {
            entries.push({id: 'repayment-' + repayment.id, title: 'Repayment from ' + row.borrower,
                date: repayment.date, payment_method: repayment.payment_method, transaction_type: 'repayment',
                category: 'Principal repaid', amount: repayment.amount, description: repayment.note || '', generated: true});
            fee(repayment, repayment.payment_method, 'repayment-' + repayment.id, 'Repayment from ' + row.borrower);
        }
    }
    return entries;
}

export const cashActivity = entries => entries.filter(row => ['income', 'expense'].includes(row.transaction_type));
export const isCredit = row => ['income', 'transfer_in', 'repayment'].includes(row.transaction_type);
export const entryLabel = kind => ({income:'Income', expense:'Expense', transfer_out:'Transfer out', transfer_in:'Transfer in', lent:'Money lent', repayment:'Principal received'})[kind] || kind;

export function summarizeFinance(transactions, openings = [], transfers = [], lendings = []) {
    const accounts = Object.fromEntries(paymentMethods.map(method => [method.key, {
        ...method, opening: 0, income: 0, expenses: 0, transferredIn: 0, transferredOut: 0, lent: 0, repaid: 0, balance: 0
    }]));
    for (const row of openings) {
        if (accounts[row.payment_method]) accounts[row.payment_method].opening = toCents(row.amount);
    }
    let income = 0, expenses = 0, lent = 0, repaid = 0, fees = 0;
    for (const entry of ledgerEntries(transactions, transfers, lendings)) {
        const amount = toCents(entry.amount);
        const account = accounts[entry.payment_method];
        if (entry.transaction_type === 'income') {
            income += amount;
            if (account) account.income += amount;
        } else if (entry.transaction_type === 'expense') {
            expenses += amount;
            if (entry.category?.trim().toLowerCase() === 'transaction fees') fees += amount;
            if (account) account.expenses += amount;
        } else if (entry.transaction_type === 'transfer_in' && account) account.transferredIn += amount;
        else if (entry.transaction_type === 'transfer_out' && account) account.transferredOut += amount;
        else if (entry.transaction_type === 'lent') {
            lent += amount;
            if (account) account.lent += amount;
        } else if (entry.transaction_type === 'repayment') {
            repaid += amount;
            if (account) account.repaid += amount;
        }
    }
    let opening = 0;
    for (const account of Object.values(accounts)) {
        account.balance = account.opening + account.income - account.expenses + account.transferredIn - account.transferredOut - account.lent + account.repaid;
        opening += account.opening;
    }
    return { income, expenses, fees, opening, lent, repaid, receivable: lent - repaid,
        balance: opening + income - expenses - lent + repaid, accounts: Object.values(accounts) };
}

export function monthlyFlow(transactions, months = 6, current = new Date()) {
    const series = [];
    for (let offset = months - 1; offset >= 0; offset--) {
        const date = new Date(current.getFullYear(), current.getMonth() - offset, 1);
        series.push({
            key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
            label: date.toLocaleDateString('en-KE', { month: 'short', year: '2-digit' }), income: 0, expenses: 0
        });
    }
    const monthMap = Object.fromEntries(series.map(month => [month.key, month]));
    for (const item of transactions) {
        const month = monthMap[item.date?.slice(0, 7)];
        if (!month) continue;
        if (item.transaction_type === 'income') month.income += toCents(item.amount);
        else if (item.transaction_type === 'expense') month.expenses += toCents(item.amount);
    }
    return series;
}

export const spendingByCategory = transactions => {
    const totals = new Map();
    for (const item of transactions) {
        if (item.transaction_type !== 'expense') continue;
        const label = item.category?.trim() || 'Uncategorized';
        const key = label.toLowerCase();
        let row = totals.get(key);
        if (!row) { row = { label, amount: 0 }; totals.set(key, row); }
        row.amount += toCents(item.amount);
    }
    return [...totals.values()].sort((a, b) => b.amount - a.amount);
};
