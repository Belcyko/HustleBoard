import DashboardOverview from "./components/DashboardOverview";
import Accounts from "./pages/Accounts";
import Lending from './pages/Lending';
import Statements from './pages/Statements';
import {summarizeFinance, ledgerEntries, cashActivity, toCents, money, todayLocal} from "./utils/finance";
import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import {Analytics, Records} from "./pages/Finance";
import {getProfile, getRecords} from "./services/api";

import { useEffect, useState, useRef } from 'react';
import Auth from './pages/Auth';
import Profile from './pages/Profile';

import {getTransactions, hasSession, logout, addTransaction, updateTransaction, deleteTransaction, } from './services/api';

import { BrowserRouter, useLocation, useNavigate, } from 'react-router-dom';

const initialForm = {
    title: '',
    transaction_type: 'income',
    amount: '',
    fee: '0',
    category: '',
    payment_method: 'mpesa',
    reference: '',
    date: todayLocal(),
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
    const [transactionReady, setTransactionReady] = useState(false);
    const [openings, setOpenings] = useState([]);
    const [transfers, setTransfers] = useState([]);
    const [lendings, setLendings] = useState([]);
    const [loanTab, setLoanTab] = useState('lent');
    const [savingTransaction, setSavingTransaction] = useState(false);
    const [accountLoading, setAccountLoading] = useState(true);
    const [accountReady, setAccountReady] = useState(false);
    const [accountError, setAccountError] = useState('');
    const [collapsed, setCollapsed] = useState(() => localStorage.getItem('hustleboard-sidebar-collapsed') === 'true');
    const [mobile, setMobile] = useState(() => window.innerWidth <= 800);
    const [mobileOpen, setMobileOpen] = useState(false);
    const menuButtonRef = useRef(null);

    useEffect(() => {
        const resize = () => {
            const isMobile = window.innerWidth <= 800;
            setMobile(isMobile);
            if (!isMobile) setMobileOpen(false);
        };
        window.addEventListener('resize', resize);
        return () => window.removeEventListener('resize', resize);
    }, []);

    function closeNavigation() {
        setMobileOpen(false);
        requestAnimationFrame(() => menuButtonRef.current?.focus());
    }

    function toggleNavigation() {
        if (mobile) {
            if (mobileOpen) closeNavigation(); else setMobileOpen(true);
        } else {
            const next = !collapsed;
            setCollapsed(next);
            localStorage.setItem('hustleboard-sidebar-collapsed', String(next));
        }
    }

    async function loadAccounts() {
        setAccountLoading(true);
        setAccountError('');
        try {
            const [newOpenings, newTransfers, newLendings] = await Promise.all([getRecords('opening-balances'), getRecords('transfers'), getRecords('lendings')]);
            setOpenings(newOpenings);
            setTransfers(newTransfers);
            setLendings(newLendings);
            setAccountReady(true);
        } catch (err) {
            setAccountReady(false);
            setAccountError('Could not load account balances: ' + err.message);
        } finally { setAccountLoading(false); }
    }
    useEffect(() => { loadAccounts(); }, []);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [editingId, setEditingId] = useState(null);

    const [form, setForm] = useState(initialForm);

const pages = [
    { name: 'Dashboard', icon: 'bi-grid' },
    { name: 'Transactions', icon: 'bi-arrow-left-right' },
    { name: 'Accounts', icon: 'bi-wallet2' },
    { name: 'Statements', icon: 'bi-file-earmark-text' },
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
    if (!pages.some(page => location.pathname === `/${page.name.toLowerCase()}`)) {
        navigate('/dashboard', { replace: true });
    }
}, [location.pathname, navigate]);

    async function loadTransactions() {
        setLoading(true);
        try {
            setError('');
            const data = await getTransactions();
            setTransactions(data);
            setTransactionReady(true);
        } catch (err) {
            setTransactionReady(false);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadTransactions();
    }, []);

    const summary = summarizeFinance(transactions, openings, transfers, lendings);
    const entries = ledgerEntries(transactions, transfers, lendings);
    const activity = cashActivity(entries);
    const financialReady = transactionReady && accountReady && !loading && !accountLoading;

    function handleChange(event) {
        setForm({
            ...form,
            [event.target.name]: event.target.value,
        });
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setSavingTransaction(true);
        try {
            setError('');

            const transactionData = {
                ...form,
                amount: form.amount,
                fee: form.fee || '0',
            };

            if (editingId) {
                await updateTransaction(editingId, transactionData);
            } else {
                await addTransaction(transactionData);
            }

            setForm({...initialForm, date: todayLocal()});
            setEditingId(null);

            await loadTransactions();
        } catch (err) {
            setError(err.message);
        } finally {setSavingTransaction(false);}
    }

    function handleEdit(item) {
        setEditingId(item.id);

        setForm({
            title: item.title,
            transaction_type: item.transaction_type,
            amount: item.amount,
            fee: item.fee ?? '0',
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
        setForm({...initialForm, date: todayLocal()});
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
<Sidebar {...{pages,activePage,navigate,onLogout,profile,collapsed,mobile,mobileOpen,closeNavigation}} />

            {/* MAIN CONTENT */}
            <main className="main-content hb-main" inert={mobile && mobileOpen ? true : undefined}>

                <Topbar {...{activePage,profile,navigate,toggleNavigation,mobile,menuButtonRef}} menuExpanded={mobile ? mobileOpen : !collapsed} />

                {error && (
                    <div className="alert alert-danger">
                        {error}
                    </div>
                )}

                {accountError && ['Dashboard', 'Accounts','Analytics','Loans','Budgets','Statements'].includes(activePage) && (
                    <div className="alert alert-warning" role="alert">{accountError} <button type="button" className="btn btn-sm btn-outline-secondary ms-2" onClick={loadAccounts}>Retry</button></div>
                )}

                {activePage === 'Dashboard' && <DashboardOverview transactions={activity} {...{transactionReady:financialReady,loading:loading||accountLoading,summary,accountReady,accountLoading}} navigate={path=>{if(path==='/loans')setLoanTab('lent');navigate(path);}} />}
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
                                <label className="form-label">Principal amount (KSh)</label>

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
                                <label className="form-label" htmlFor="transaction-fee">Transaction fee (KSh)</label>
                                <input id="transaction-fee" type="number" name="fee" className="form-control" min="0" max="9999999999.99" step="0.01" value={form.fee} onChange={handleChange}/>
                                <small className="text-muted">Enter the principal excluding any fee. The fee is recorded as a separate expense.</small>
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

                            <button type="submit" className="btn btn-primary w-100" disabled={savingTransaction}>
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
                            <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap"><h4>Recent Transactions</h4><button type="button" className="hb-text-button" onClick={()=>navigate('/statements')}>Statement / Import <i className="bi bi-arrow-right"/></button></div>
                            <p>Your recorded financial activities.</p><div className="d-flex flex-wrap gap-2 mb-3 hb-filter-bar"><input className="form-control" aria-label="Search transactions" placeholder="Search transactions" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Transaction type filter" className="form-select w-auto" value={type} onChange={e=>setType(e.target.value)}><option value="all">All types</option><option value="income">Income</option><option value="expense">Expense</option></select><select aria-label="Payment method" className="form-select w-auto" value={method} onChange={e=>setMethod(e.target.value)}>{["all","mpesa","bank","cash","loan"].map(m=><option key={m} value={m}>{m=== "all"?"All methods":m}</option>)}</select><input aria-label="Transaction month" type="month" className="form-control w-auto" value={month} onChange={e=>setMonth(e.target.value)}/></div>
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
                                                    {money(toCents(item.amount))}
                                                    {toCents(item.fee)>0&&<small className="d-block text-muted">Fee {money(toCents(item.fee))}</small>}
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

{activePage === 'Accounts' && <Accounts {...{summary,openings,transfers,accountReady,transactionReady}} loading={loading || accountLoading} onOpeningsChange={setOpenings} onTransfersChange={setTransfers} onReload={() => {loadAccounts();loadTransactions();}} />}
{activePage === 'Analytics' && (financialReady ? <Analytics transactions={activity}/> : <div className="hb-panel">Financial activity is loading or unavailable.</div>)}
{activePage === 'Budgets' && <Records key="budgets" kind="budgets" transactions={activity}/>}
{activePage === 'Statements' && <Statements entries={entries} ready={financialReady} onImported={loadTransactions}/>}
{activePage === 'Loans' && <><div className="hb-loan-tabs hb-no-print"><button type="button" className={loanTab==='lent'?'active':''} onClick={()=>setLoanTab('lent')}>Money lent</button><button type="button" className={loanTab==='borrowed'?'active':''} onClick={()=>setLoanTab('borrowed')}>Money borrowed</button></div>{loanTab==='lent'?<Lending lendings={lendings} ready={accountReady&&!accountLoading} onReload={loadAccounts}/>:<><div className="hb-panel mb-3"><small className="text-muted">Existing borrowed-loan records track debt only and do not automatically change recorded cash balances.</small></div><Records key="loans" kind="loans" transactions={transactions}/></>}</>}
<footer className="footer">
                    HustleBoard © 2026
                </footer>

            </main>

        </div>
    );
}

function AppContent() {
    const [authenticated, setAuthenticated] = useState(hasSession);
    const [notice, setNotice] = useState('');
    const navigate = useNavigate();

    function handleLogin() {
        setNotice('');
        setAuthenticated(true);
        navigate('/dashboard', { replace: true });
    }

    function handleLogout() {
        logout();
        setNotice('');
        setAuthenticated(false);
        navigate('/login', { replace: true });
    }

    useEffect(() => {
        function expired() {
            setNotice('Your session has expired. Please sign in again.');
            setAuthenticated(false);
            navigate('/login', { replace: true });
        }
        window.addEventListener('hustleboard:expired', expired);
        return () => window.removeEventListener('hustleboard:expired', expired);
    }, [navigate]);

    if (!authenticated) {
        return <Auth onLogin={handleLogin} notice={notice} />;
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
