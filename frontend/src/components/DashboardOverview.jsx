import {useState} from 'react';
import StatCard from './StatCard';
import {money, methodLabel, dateLabel, monthlyFlow, spendingByCategory, toCents} from '../utils/finance';

const tones = ['#0b967c', '#6b84b5', '#efb363', '#966ca5', '#6f9eab', '#c4cbd5'];

function axisLabel(cents) {
    const value = cents / 100;
    return value >= 1000 ? (value / 1000).toLocaleString('en-KE', {maximumFractionDigits: 1}) + 'k' : value.toLocaleString('en-KE', {maximumFractionDigits: 1});
}

export function CashFlowChart({transactions}) {
    const [period, setPeriod] = useState(6);
    const series = monthlyFlow(transactions, period);
    const largest = Math.max(0, ...series.flatMap(month => [month.income, month.expenses]));
    const step = largest ? Math.max(100, Math.ceil(largest / 4 / (10 ** Math.floor(Math.log10(largest / 4)))) * 10 ** Math.floor(Math.log10(largest / 4))) : 10000;
    const ceiling = step * 4;
    return (
        <section className="hb-panel hb-chart-card">
            <div className="hb-section-header">
                <div><h4>Cash flow</h4><p>Monthly income and expenses · KSh</p></div>
                <select className="form-select hb-period-select" aria-label="Cash flow period" value={period} onChange={e => setPeriod(Number(e.target.value))}>
                    <option value={3}>Last 3 months</option><option value={6}>Last 6 months</option><option value={12}>Last 12 months</option>
                </select>
            </div>
            <div className="hb-chart-legend"><span><i className="hb-income-dot"/>Income</span><span><i className="hb-expense-dot"/>Expenses</span></div>
            <div className="hb-chart-scroll">
                <div className={`hb-chart ${period === 12 ? 'hb-chart-wide' : ''}`}>
                    <div className="hb-y-axis">{[4,3,2,1,0].map(n => <span key={n}>{axisLabel(n*step)}</span>)}</div>
                    <div className="hb-plot">
                        <div className="hb-grid-lines">{[0,1,2,3,4].map(n => <div key={n}/>)}</div>
                        <div className="hb-month-bars">
                            {series.map(month => (
                                <div className="hb-month" key={month.key}>
                                    <div className="hb-bar-pair" role="img" aria-label={`${month.label}: income ${money(month.income)}, expenses ${money(month.expenses)}`}>
                                        <div className="hb-bar hb-income-bar" style={{height:`${month.income / ceiling * 100}%`}} title={`${month.label}: income ${money(month.income)}`}/>
                                        <div className="hb-bar hb-expense-bar" style={{height:`${month.expenses / ceiling * 100}%`}} title={`${month.label}: expenses ${money(month.expenses)}`}/>
                                    </div>
                                    <span className="hb-month-label">{month.label}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
            {!largest && <p className="hb-chart-empty">No income or expenses recorded in this period.</p>}
        </section>
    );
}

export function SpendingCard({transactions}) {
    const categories = spendingByCategory(transactions);
    const total = categories.reduce((n, item) => n + item.amount, 0);
    const included = categories.slice(0, 5);
    if (categories.length > 5) included.push({label: 'Other categories', amount: categories.slice(5).reduce((n, item) => n + item.amount, 0)});
    let start = 0;
    const slices = included.map((category, i) => {
        const next = start + category.amount / total * 100;
        const result = `${tones[i]} ${start}% ${next}%`;
        start = next; return result;
    });
    return (
        <section className="hb-panel hb-spending-card">
            <div className="hb-section-header"><div><h4>Spending breakdown</h4><p>All recorded expenses</p></div></div>
            {total > 0 ? (
                <>
                    <div className="hb-donut" role="img" aria-label={`Total expenses ${money(total)}`} style={{background: `conic-gradient(${slices.join(', ')})`}}>
                        <div className="hb-donut-center"><small>Total spent</small><strong>{money(total)}</strong></div>
                    </div>
                    <div className="hb-spending-list">
                        {included.map((row, i) => (
                            <div key={row.label} className="hb-spending-row"><i style={{background: tones[i]}}/><span>{row.label}</span><strong>{money(row.amount)}</strong><small>{Math.round(row.amount / total * 100)}%</small></div>
                        ))}
                    </div>
                </>
            ) : <div className="hb-empty"><span><i className="bi bi-pie-chart"/></span><p>No spending recorded yet.</p></div>}
        </section>
    );
}

export default function DashboardOverview({transactions, transactionReady, loading, summary, accountReady, accountLoading, navigate}) {
    const recent = [...transactions].sort((a,b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))).slice(0,5);
    return (
        <div className="dashboard-overview hb-dashboard">
            <div className="hb-overview-header">
                <div><h1>Financial overview</h1><p>All recorded activity</p></div>
                <button className="btn btn-primary hb-primary" onClick={() => navigate('/transactions')}><i className="bi bi-plus-lg"/> Add transaction</button>
            </div>
            <section className="summary-grid hb-summary-grid">
                <StatCard title="Recorded balance" cents={transactionReady && accountReady ? summary.balance : null} icon="bi-wallet2" color="balance" note={accountReady ? `Opening balances: ${money(summary.opening)}` : accountLoading ? 'Loading account balances…' : 'Account balances unavailable'}/>
                <StatCard title="Total income" cents={transactionReady ? summary.income : null} icon="bi-arrow-down-left" color="income" note="All recorded income"/>
                <StatCard title="Total expenses" cents={transactionReady ? summary.expenses : null} icon="bi-arrow-up-right" color="expense" note={accountReady ? `Includes fees: ${money(summary.fees)}` : "All recorded expenses"}/>
            </section>
            {accountReady && summary.receivable > 0 && <div className="hb-receivable-strip"><span><i className="bi bi-person-check"/> Money owed to you <strong>{money(summary.receivable)}</strong></span><button className="hb-text-button" onClick={() => navigate('/loans')}>View lending <i className="bi bi-arrow-right"/></button></div>}
            {!transactionReady ? <div className="hb-panel hb-empty" role="status">{loading ? 'Loading your financial activity…' : 'Financial activity could not be loaded. Try refreshing.'}</div> :
                <div className="hb-dashboard-charts"><CashFlowChart transactions={transactions}/><SpendingCard transactions={transactions}/></div>}
            <div className="hb-dashboard-lower">
                <section className="hb-panel hb-recent-card">
                    <div className="hb-section-header"><div><h4>Recent transactions</h4><p>Latest recorded income and expenses</p></div><button className="hb-text-button" onClick={() => navigate('/transactions')}>View all <i className="bi bi-arrow-right"/></button></div>
                    {!recent.length ? <div className="hb-empty"><span><i className="bi bi-receipt"/></span><p>{loading ? 'Loading…' : transactionReady ? 'No transactions yet.' : 'Transactions unavailable.'}</p><button className="hb-text-button" onClick={() => navigate('/transactions')}>Add a transaction</button></div> :
                        <div className="hb-recent-list">{recent.map(item => (
                            <div className="hb-recent-item" key={item.id}>
                                <span className={`hb-transaction-icon ${item.transaction_type}`}><i className={`bi ${item.transaction_type === 'income' ? 'bi-arrow-down-left' : 'bi-arrow-up-right'}`}/></span>
                                <div className="hb-transaction-name"><strong>{item.title}</strong><small>{item.category} · {methodLabel(item.payment_method)}</small></div>
                                <time dateTime={item.date}>{dateLabel(item.date)}</time>
                                <strong className={item.transaction_type === 'income' ? 'hb-positive' : 'hb-negative'}>{item.transaction_type === 'income' ? '+' : '−'}{money(toCents(item.amount))}</strong>
                            </div>
                        ))}</div>}
                </section>
                <section className="hb-panel hb-account-preview">
                    <div className="hb-section-header"><div><h4>Account balances</h4><p>Recorded payment methods</p></div><button className="hb-text-button" onClick={() => navigate('/accounts')}>Manage <i className="bi bi-arrow-right"/></button></div>
                    {accountReady && transactionReady ? summary.accounts.filter(account => account.key !== 'loan' || account.balance !== 0).map(account => (
                        <div key={account.key} className="hb-account-preview-row">
                            <span className={`hb-account-icon ${account.color}`}><i className={`bi ${account.icon}`}/></span><span>{account.label}</span><strong className={account.balance < 0 ? 'hb-negative' : ''}>{money(account.balance)}</strong>
                        </div>
                    )) : <div className="hb-empty">{accountLoading || loading ? 'Loading accounts…' : 'Account balances unavailable.'}</div>}
                </section>
            </div>
        </div>
    );
}
