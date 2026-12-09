import StatCard from "./components/StatCard";
import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import {Accounts, Analytics, Records} from "./pages/Finance";
import {getProfile} from "./services/api";

import { useEffect, useState } from 'react';
import Auth from './pages/Auth';
import Profile from './pages/Profile';

import {getTransactions, getAccessToken, logout, addTransaction, updateTransaction, deleteTransaction, } from './services/api';

import { BrowserRouter, useLocation, useNavigate, } from 'react-router-dom';

const initialForm = {
    title: '',
    transaction_type: 'income',
    amount: '',
    category: '',
    payment_method: 'mpesa',
    reference: '',
    date: new Date().toISOString().split('T')[0],
    description: '',
};

function Dashboard({onLogout}) {
 const [profile,setProfile]=useState({});
 const [search,setSearch]=useState('');
 const [type,setType]=useState('all');
 const [method,setMethod]=useState('all');
 const [month,setMonth]=useState('');
 useEffect(()=>{getProfile().then(setProfile).catch(err=>setError(err.message));},[]);
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [editingId, setEditingId] = useState(null);

    const [form, setForm] = useState(initialForm);

const pages = [
    { name: 'Dashboard', icon: 'bi-grid' },
    { name: 'Transactions', icon: 'bi-arrow-left-right' },
    { name: 'Accounts', icon: 'bi-wallet2' },
    { name: 'Analytics', icon: 'bi-bar-chart' },
    { name: 'Budgets', icon: 'bi-pie-chart' },
    { name: 'Loans', icon: 'bi-cash-stack' },
    { name: 'Profile', icon: 'bi-person' },
];

const navigate = useNavigate();
const location = useLocation();

const activePage =
    pages.find(
        page => `/${page.name.toLowerCase()}` === location.pathname
    )?.name || 'Dashboard';

useEffect(() => {
    if (location.pathname === '/') {
        navigate('/dashboard', { replace: true });
    }
}, [location.pathname, navigate]);

    async function loadTransactions() {
        try {
            setError('');
            const data = await getTransactions();
            setTransactions(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadTransactions();
    }, []);

    const totalIncome = transactions
        .filter(item => item.transaction_type === 'income')
        .reduce((total, item) => total + Number(item.amount), 0);

    const totalExpenses = transactions
        .filter(item => item.transaction_type === 'expense')
        .reduce((total, item) => total + Number(item.amount), 0);

    const balance = totalIncome - totalExpenses;

    function handleChange(event) {
        setForm({
            ...form,
            [event.target.name]: event.target.value,
        });
    }

    async function handleSubmit(event) {
        event.preventDefault();

        try {
            setError('');

            const transactionData = {
                ...form,
                amount: Number(form.amount),
            };

            if (editingId) {
                await updateTransaction(editingId, transactionData);
            } else {
                await addTransaction(transactionData);
            }

            setForm(initialForm);
            setEditingId(null);

            await loadTransactions();
        } catch (err) {
            setError(err.message);
        }
    }

    function handleEdit(item) {
        setEditingId(item.id);

        setForm({
            title: item.title,
            transaction_type: item.transaction_type,
            amount: item.amount,
            category: item.category,
            payment_method: item.payment_method,
            reference: item.reference || '',
            date: item.date,
            description: item.description || '',
        });

        window.scrollTo({
            top: 0,
            behavior: 'smooth',
        });
    }

    function cancelEdit() {
        setEditingId(null);
        setForm(initialForm);
    }

    async function handleDelete(id) {
        if (!window.confirm('Are you sure you want to delete this transaction?')) {
            return;
        }

        try {
            setError('');
            await deleteTransaction(id);
            await loadTransactions();

            if (editingId === id) {
                cancelEdit();
            }
        } catch (err) {
            setError(err.message);
        }
    }

    const filtered = transactions.filter(item => (type === "all" || item.transaction_type === type) && (method === "all" || item.payment_method === method) && (!month || item.date.startsWith(month)) && `${item.title} ${item.category} ${item.payment_method}`.toLowerCase().includes(search.toLowerCase()));
    return (
        <div className="app-container">

            
{/* SIDEBAR */}
<Sidebar {...{pages,activePage,navigate,onLogout}} />

            {/* MAIN CONTENT */}
            <main className="main-content">

                <Topbar {...{activePage,profile,navigate}} />

                {error && (
                    <div className="alert alert-danger">
                        {error}
                    </div>
                )}

                {/* SUMMARY CARDS */}
                <section id="dashboard" className="summary-grid" style={{ display: activePage === 'Dashboard' ? 'grid' : 'none' }}
>

                    <StatCard title="Total Income" amount={totalIncome} icon="bi-arrow-down-left" color="income" note="Money received" />
<StatCard title="Total Expenses" amount={totalExpenses} icon="bi-arrow-up-right" color="expense" note="Money spent" />
<StatCard title="Current Balance" amount={balance} icon="bi-wallet" color="balance" note="Income minus expenses" />
</section>

                {activePage === 'Dashboard' && <div className="dashboard-overview">
                    <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2"><h4>Financial overview</h4><button className="btn btn-primary" onClick={()=>navigate('/transactions')}><i className="bi bi-plus-lg"/> Add transaction</button></div>
                    <Analytics transactions={transactions}/>
                    <div className="panel mt-3"><div className="d-flex justify-content-between align-items-center"><h4>Recent transactions</h4><button className="btn btn-outline-secondary btn-sm" onClick={()=>navigate('/transactions')}>View all</button></div>{transactions.slice(0,5).map(t=><div className="recent-row" key={t.id}><div><strong>{t.title}</strong><small>{t.category} · {t.date}</small></div><strong className={t.transaction_type==='income'?'text-success':'text-danger'}>{t.transaction_type==='income'?'+':'−'}KSh {Number(t.amount).toLocaleString('en-KE')}</strong></div>)}{!transactions.length&&<p>No transactions yet.</p>}</div>
                </div>}
                {/* TRANSACTION FORM */}
              <section
    className="content-grid" style={{display: activePage === 'Transactions' ? 'grid' : 'none'
    }}
>

                    <div className="panel transaction-form-panel">

                        <div className="panel-heading">
                            <h4>
                                {editingId ? 'Edit Transaction' : 'Add Transaction'}
                            </h4>

                            <p>
                                {editingId
                                    ? 'Update your transaction details.'
                                    : 'Record your income or expenses.'}
                            </p>
                        </div>

                        <form onSubmit={handleSubmit}>

                            <div className="mb-3">
                                <label className="form-label">Transaction Title</label>

                                <input
                                    type="text"
                                    name="title"
                                    className="form-control"
                                    placeholder="e.g. Monthly salary"
                                    value={form.title}
                                    onChange={handleChange}
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label">Transaction Type</label>

                                <select
                                    name="transaction_type"
                                    className="form-select"
                                    value={form.transaction_type}
                                    onChange={handleChange}
                                >
                                    <option value="income">Income</option>
                                    <option value="expense">Expense</option>
                                </select>
                            </div>

                            <div className="mb-3">
                                <label className="form-label">Amount (KSh)</label>

                                <input
                                    type="number"
                                    name="amount"
                                    className="form-control"
                                    placeholder="Enter amount"
                                    min="0.01"
                                    step="0.01"
                                    value={form.amount}
                                    onChange={handleChange}
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label">Category</label>

                                <input
                                    type="text"
                                    name="category"
                                    className="form-control"
                                    placeholder="e.g. Food, Rent, Salary"
                                    value={form.category}
                                    onChange={handleChange}
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label">Payment Method</label>

                                <select
                                    name="payment_method"
                                    className="form-select"
                                    value={form.payment_method}
                                    onChange={handleChange}
                                    required
                                >
                                    <option value="mpesa">M-Pesa</option>
                                    <option value="bank">Bank</option>
                                    <option value="cash">Cash</option>
                                    <option value="loan">Loan</option>
                                </select>
                            </div>

                            <div className="mb-3">
                                <label className="form-label">
                                    Reference Number (Optional)
                                </label>

                                <input
                                    type="text"
                                    name="reference"
                                    className="form-control"
                                    placeholder="e.g. M-Pesa transaction code"
                                    value={form.reference}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label">Date</label>

                                <input
                                    type="date"
                                    name="date"
                                    className="form-control"
                                    value={form.date}
                                    onChange={handleChange}
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label">
                                    Transaction Message / Description
                                </label>

                                <textarea
                                    name="description"
                                    className="form-control"
                                    rows="3"
                                    placeholder="Add transaction details..."
                                    value={form.description}
                                    onChange={handleChange}
                                ></textarea>
                            </div>

                            <button type="submit" className="btn btn-primary w-100">
                                <i className={`bi ${editingId ? 'bi-check-lg' : 'bi-plus-lg'}`}></i>
                                {editingId ? ' Update Transaction' : ' Save Transaction'}
                            </button>

                            {editingId && (
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary w-100 mt-2"
                                    onClick={cancelEdit}
                                >
                                    Cancel Editing
                                </button>
                            )}

                        </form>

                    </div>

                    {/* TRANSACTION HISTORY */}
                    <div id="transactions" className="panel transactions-panel">

                        <div className="panel-heading">
                            <h4>Recent Transactions</h4>
                            <p>Your recorded financial activities.</p><div className="d-flex gap-2 mb-3"><input className="form-control" placeholder="Search transactions" value={search} onChange={e=>setSearch(e.target.value)}/><select className="form-select w-auto" value={type} onChange={e=>setType(e.target.value)}><option value="all">All types</option><option value="income">Income</option><option value="expense">Expense</option></select><select aria-label="Payment method" className="form-select w-auto" value={method} onChange={e=>setMethod(e.target.value)}>{["all","mpesa","bank","cash","loan"].map(m=><option key={m} value={m}>{m=== "all"?"All methods":m}</option>)}</select><input aria-label="Transaction month" type="month" className="form-control w-auto" value={month} onChange={e=>setMonth(e.target.value)}/></div>
                        </div>

                        {loading ? (
                            <p>Loading transactions...</p>
                        ) : filtered.length === 0 ? (
                            <p className="empty-state">
                                No matching transactions.
                            </p>
                        ) : (

                            <div className="table-responsive">

                                <table className="table align-middle">

                                    <thead>
                                        <tr>
                                            <th>Transaction</th>
                                            <th>Category</th>
                                            <th>Method</th>
                                            <th>Date</th>
                                            <th>Amount</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>

                                    <tbody>

                                        {filtered.map(item => (

                                            <tr key={item.id}>

                                                <td>
                                                    <strong>{item.title}</strong>
                                                    <br />
                                                    <small className="text-muted">
                                                        {item.transaction_type}
                                                    </small>
                                                </td>

                                                <td>{item.category}</td>

                                                <td>
                                                    <span className="badge bg-light text-dark">
                                                        {item.payment_method || 'cash'}
                                                    </span>
                                                </td>

                                                <td>{item.date}</td>

                                                <td className={
                                                    item.transaction_type === 'income'
                                                        ? 'text-success fw-bold'
                                                        : 'text-danger fw-bold'
                                                }>
                                                    {item.transaction_type === 'income' ? '+' : '-'}
                                                    KSh {Number(item.amount).toLocaleString('en-KE')}
                                                </td>

                                                <td>
                                                    <div className="d-flex gap-1">

                                                        <button
                                                            className="btn btn-sm btn-outline-primary"
                                                            onClick={() => handleEdit(item)}
                                                            title="Edit transaction"
                                                        >
                                                            <i className="bi bi-pencil"></i>
                                                        </button>

                                                        <button
                                                            className="btn btn-sm btn-outline-danger"
                                                            onClick={() => handleDelete(item.id)}
                                                            title="Delete transaction"
                                                        >
                                                            <i className="bi bi-trash"></i>
                                                        </button>

                                                    </div>
                                                </td>

                                            </tr>

                                        ))}

                                    </tbody>

                                </table>

                            </div>

                        )}

                    </div>

                </section>


{activePage === 'Profile' && <Profile onUpdated={setProfile} />}

{activePage === 'Accounts' && <Accounts transactions={transactions}/>}
{activePage === 'Analytics' && <Analytics transactions={transactions}/>}
{activePage === 'Budgets' && <Records key="budgets" kind="budgets" transactions={transactions}/>}
{activePage === 'Loans' && <Records key="loans" kind="loans" transactions={transactions}/>}
<footer className="footer">
                    HustleBoard © 2026 | Personal Finance Management System
                </footer>

            </main>

        </div>
    );
}

function AppContent() {
    const [authenticated, setAuthenticated] = useState(
        Boolean(getAccessToken())
    );

    function handleLogout() {
        logout();
        setAuthenticated(false);
    }

    useEffect(()=>{const expired=()=>setAuthenticated(false); window.addEventListener("hustleboard:expired",expired); return ()=>window.removeEventListener("hustleboard:expired",expired);},[]);

    if (!authenticated) {
        return (
            <Auth onLogin={() => setAuthenticated(true)} />
        );
    }

    return <Dashboard onLogout={handleLogout} />;
}

function App() {
    return (
        <BrowserRouter>
            <AppContent />
        </BrowserRouter>
    );
}

export default App;
