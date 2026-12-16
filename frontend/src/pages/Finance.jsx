import {useState,useEffect} from 'react';
import {getRecords,saveRecord,removeRecord} from '../services/api';
const money = n => `KSh ${Number(n).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const sum = rows => rows.reduce((total,row)=>total+Number(row.amount),0);
import {CashFlowChart, SpendingCard} from '../components/DashboardOverview';
export function Analytics({transactions}) {
    return <div className="hb-dashboard-charts hb-analytics-page"><CashFlowChart transactions={transactions}/><SpendingCard transactions={transactions}/></div>;
}
function todayLocal() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function emptyRecord(budget, month) {
    return budget
        ? { category: '', month: month || todayLocal().slice(0, 7), limit: '' }
        : { lender: '', amount: '', repaid: '0', due_date: '' };
}

export function Records({ kind, transactions }) {
    const budget = kind === 'budgets';
    const noun = budget ? 'budget' : 'loan';
    const [selectedMonth, setSelectedMonth] = useState(todayLocal().slice(0, 7));
    const [form, setForm] = useState(() => emptyRecord(budget));
    const [rows, setRows] = useState([]);
    const [editingId, setEditingId] = useState(null);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        getRecords(kind).then(data => {
            if (!cancelled) setRows(data);
        }).catch(err => {
            if (!cancelled) setError('Could not load records: ' + err.message);
        }).finally(() => {
            if (!cancelled) setLoading(false);
        });
        return () => { cancelled = true; };
    }, [kind, reload]);

    function resetForm(month = selectedMonth) {
        setForm(emptyRecord(budget, month));
        setEditingId(null);
    }

    function changeMonth(month) {
        setSelectedMonth(month);
        // A new budget defaults to the month currently being viewed.
        if (!editingId) setForm(previous => ({ ...previous, month: month || todayLocal().slice(0, 7) }));
    }

    async function submit(event) {
        event.preventDefault();
        setError('');
        setMessage('');
        setBusy(true);
        try {
            // HTML month inputs use YYYY-MM; Django DateField uses YYYY-MM-DD.
            if (budget && !/^\d{4}-(0[1-9]|1[0-2])$/.test(form.month)) {
                throw new Error('Choose a valid budget month.');
            }
            const data = budget
                ? { category: form.category.trim(), month: form.month + '-01', limit: form.limit }
                : { ...form, lender: form.lender.trim() };
            const saved = await saveRecord(kind, data, editingId);
            setRows(previous => editingId
                ? previous.map(row => row.id === saved.id ? saved : row)
                : [saved, ...previous]);
            const savedMonth = budget ? saved.month.slice(0, 7) : selectedMonth;
            if (budget) setSelectedMonth(savedMonth);
            resetForm(savedMonth);
            setMessage(`${budget ? 'Budget' : 'Loan'} ${editingId ? 'updated' : 'added'} successfully.`);
        } catch (err) {
            // Preserve the form when validation, network or server errors occur.
            setError('Could not save ' + noun + ': ' + err.message);
        } finally {
            setBusy(false);
        }
    }

    async function remove(id) {
        if (!window.confirm('Delete this ' + noun + '?')) return;
        setError('');
        setMessage('');
        setBusy(true);
        try {
            await removeRecord(kind, id);
            setRows(previous => previous.filter(row => row.id !== id));
            if (editingId === id) resetForm();
            setMessage(`${budget ? 'Budget' : 'Loan'} deleted successfully.`);
        } catch (err) {
            setError('Could not delete ' + noun + ': ' + err.message);
        } finally {
            setBusy(false);
        }
    }

    const fields = budget
        ? [['category', 'Category', 'text'], ['month', 'Month', 'month'], ['limit', 'Spending limit (KSh)', 'number']]
        : [['lender', 'Lender', 'text'], ['amount', 'Loan amount (KSh)', 'number'], ['repaid', 'Total repaid (KSh)', 'number'], ['due_date', 'Due date', 'date']];

    function edit(row) {
        setError('');
        setMessage('');
        setEditingId(row.id);
        setForm(Object.fromEntries(fields.map(([key]) => [
            key,
            key === 'month' ? row.month.slice(0, 7) : row[key]
        ])));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    const categories = [...new Set(transactions.filter(t => t.transaction_type === 'expense').map(t => t.category.trim()))];
    const usedFor = row => budget
        ? sum(transactions.filter(t => t.transaction_type === 'expense'
            && t.category.trim().toLowerCase() === row.category.trim().toLowerCase()
            && t.date.startsWith(row.month.slice(0, 7))))
        : Number(row.repaid);

    const visible = budget
        ? rows.filter(row => !selectedMonth || row.month.startsWith(selectedMonth))
        : rows;
    const planned = visible.reduce((n, row) => n + Number(budget ? row.limit : row.amount), 0);
    const usedTotal = visible.reduce((n, row) => n + usedFor(row), 0);

    return (
        <div className="page-content">
            {budget && (
                <div className="mb-3">
                    <label className="form-label" htmlFor="budget-view-month">View budgets for</label>
                    <div className="d-flex gap-2 align-items-center flex-wrap">
                        <input id="budget-view-month" type="month" className="form-control w-auto"
                            value={selectedMonth} onChange={e => changeMonth(e.target.value)} disabled={busy} />
                        <button type="button" className="btn btn-outline-secondary" disabled={busy}
                            onClick={() => changeMonth('')}>All months</button>
                    </div>
                </div>
            )}
            <div className="record-summary">
                {[[budget ? 'Total budget limits' : 'Total borrowed', planned],
                  [budget ? 'Matched spending' : 'Total repaid', usedTotal],
                  [budget ? 'Remaining budget' : 'Outstanding debt', planned - usedTotal]].map(([label, value]) => (
                    <div className="panel" key={label}><small>{label}</small><h3>{money(value)}</h3></div>
                ))}
            </div>
            <div className="panel">
                <h4>{editingId ? 'Edit' : 'Add'} {noun}</h4>
                {error && <div role="alert" className="alert alert-danger">{error}</div>}
                {message && <div role="status" className="alert alert-success">{message}</div>}
                <form onSubmit={submit} className="row g-3">
                    {budget && <datalist id="expense-categories">{categories.map(c => <option key={c} value={c} />)}</datalist>}
                    {fields.map(([key, label, type]) => (
                        <div className="col-md-6" key={key}>
                            <label htmlFor={kind + '-' + key} className="form-label">{label}</label>
                            <input id={kind + '-' + key} name={key} list={key === 'category' ? 'expense-categories' : undefined}
                                className="form-control" required type={type} disabled={busy}
                                maxLength={key === 'category' ? 50 : key === 'lender' ? 100 : undefined}
                                min={type === 'number' ? (key === 'repaid' ? 0 : 0.01) : undefined}
                                max={type === 'number' ? 9999999999.99 : undefined}
                                step={type === 'number' ? '0.01' : undefined}
                                value={form[key]}
                                onChange={e => setForm(previous => ({ ...previous, [key]: e.target.value }))} />
                            {key === 'category' && <small className="text-muted">Choose an existing expense category or enter a new one.</small>}
                        </div>
                    ))}
                    <div>
                        <button type="submit" disabled={busy || loading} className="btn btn-success">
                            {busy ? 'Please wait…' : editingId ? 'Update ' + noun : 'Save ' + noun}
                        </button>
                        {editingId && <button type="button" disabled={busy} className="btn btn-secondary ms-2" onClick={() => resetForm()}>Cancel</button>}
                    </div>
                </form>
            </div>
            <div className="panel mt-3">
                <div className="d-flex align-items-center justify-content-between mb-2">
                    <h4>{budget ? 'Your budgets' : 'Your loans'}</h4>
                    <button type="button" disabled={busy || loading} className="btn btn-sm btn-outline-secondary"
                        onClick={() => setReload(value => value + 1)}>Refresh list</button>
                </div>
                {loading ? <p>Loading records…</p> : !visible.length && <p>No {kind} {budget && selectedMonth ? 'for this month' : 'yet'}.</p>}
                {visible.map(row => {
                    const used = usedFor(row);
                    const limit = Number(budget ? row.limit : row.amount);
                    const status = budget ? (used > limit ? 'Over budget' : 'Within budget')
                        : (used >= limit ? 'Paid' : row.due_date < todayLocal() ? 'Overdue' : 'Outstanding');
                    return (
                        <div className="border-bottom py-3" key={row.id}>
                            <h5>{budget ? row.category : row.lender}</h5>
                            <p className="fw-semibold">{status}</p>
                            <p>{budget ? row.month.slice(0, 7) : `Due ${row.due_date}`} · {money(used)} / {money(limit)} · {money(limit - used)} remaining</p>
                            <div className="progress mb-2">
                                <div className={`progress-bar ${used > limit ? 'bg-danger' : 'bg-success'}`}
                                    style={{ width: `${Math.min(100, used / limit * 100)}%` }} />
                            </div>
                            <button type="button" disabled={busy || loading} className="btn btn-sm btn-outline-primary me-2" onClick={() => edit(row)}>Edit</button>
                            <button type="button" disabled={busy || loading} className="btn btn-sm btn-outline-danger" onClick={() => remove(row.id)}>Delete</button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
