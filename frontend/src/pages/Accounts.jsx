import {useEffect, useRef, useState} from 'react';
import {saveRecord, removeRecord} from '../services/api';
import {accountMethods, methodLabel, dateLabel, money, toCents, todayLocal} from '../utils/finance';

const blankTransfer = () => ({source: 'bank', destination: 'mpesa', amount: '', fee: '0', date: todayLocal(), note: ''});

export default function Accounts({summary, openings, transfers, accountReady, transactionReady, loading, onOpeningsChange, onTransfersChange, onReload}) {
    const [opening, setOpening] = useState(null);
    const [transfer, setTransfer] = useState(blankTransfer);
    const [editingId, setEditingId] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const openingInput = useRef(null);
    const transferInput = useRef(null);
    const ready = accountReady && transactionReady;
    const sortedTransfers = [...transfers].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

    useEffect(() => { if (opening) openingInput.current?.focus(); }, [opening?.payment_method]);

    function editOpening(method) {
        const saved = openings.find(row => row.payment_method === method);
        setOpening({id: saved?.id || null, payment_method: method, amount: saved?.amount ?? '0.00'});
        setMessage(''); setError('');
    }

    async function saveOpening(event) {
        event.preventDefault();
        setBusy(true); setMessage(''); setError('');
        try {
            const saved = await saveRecord('opening-balances', {payment_method: opening.payment_method, amount: opening.amount}, opening.id);
            onOpeningsChange(previous => [...previous.filter(row => row.payment_method !== saved.payment_method), saved]);
            setOpening(null);
            setMessage(methodLabel(saved.payment_method) + ' opening balance saved.');
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }

    function editTransfer(row) {
        setEditingId(row.id);
        setTransfer({source: row.source, destination: row.destination, amount: row.amount, fee: row.fee ?? "0", date: row.date, note: row.note || ''});
        setError(''); setMessage('');
        transferInput.current?.focus();
        transferInput.current?.scrollIntoView?.({behavior: 'smooth', block: 'center'});
    }

    function resetTransfer() { setEditingId(null); setTransfer(blankTransfer()); }

    async function saveTransfer(event) {
        event.preventDefault();
        setError(''); setMessage(''); setBusy(true);
        try {
            if (transfer.source === transfer.destination) throw new Error('Select two different accounts.');
            const saved = await saveRecord('transfers', transfer, editingId);
            onTransfersChange(previous => [saved, ...previous.filter(row => row.id !== saved.id)]);
            setMessage(editingId ? 'Transfer updated.' : 'Transfer recorded.');
            resetTransfer();
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }

    async function deleteTransfer(id) {
        if (!window.confirm('Delete this transfer? Its effect on both balances will be reversed.')) return;
        setBusy(true); setError(''); setMessage('');
        try {
            await removeRecord('transfers', id);
            onTransfersChange(previous => previous.filter(row => row.id !== id));
            if (editingId === id) resetTransfer();
            setMessage('Transfer deleted.');
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }

    return (
        <div className="hb-accounts page-content">
            <div className="hb-overview-header"><div><h1>Your accounts</h1><p>Track manually recorded balances, not live financial accounts.</p></div><button className="btn btn-outline-secondary" disabled={busy || loading} onClick={onReload}><i className="bi bi-arrow-clockwise"/> Refresh balances</button></div>
            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            {message && <div className="alert alert-success" role="status">{message}</div>}
            {!ready && <div className="hb-panel mb-3" role="status">{loading ? 'Loading saved balances…' : 'Balances could not be loaded. Refresh before making changes.'}</div>}
            <div className="hb-accounts-summary">
                {summary.accounts.filter(account => account.key !== 'loan').map(account => (
                    <section className="hb-panel hb-account-card" key={account.key}>
                        <div className="hb-account-card-top"><div className={`hb-account-icon ${account.color}`}><i className={`bi ${account.icon}`}/></div><h4>{account.label}</h4></div>
                        <small>Recorded balance</small>
                        <h2 className={account.balance < 0 ? 'hb-negative' : ''}>{ready ? money(account.balance) : '—'}</h2>
                        <div className="hb-balance-details">
                            {[['Opening balance', account.opening], ['Income', account.income], ['Expenses', -account.expenses], ['Transfers in', account.transferredIn], ['Transfers out', -account.transferredOut], ['Money lent', -account.lent], ['Principal received', account.repaid]].map(([label, value]) =>
                                <div key={label}><span>{label}</span><strong>{ready ? money(value) : '—'}</strong></div>)}
                        </div>
                        <button className="hb-text-button" disabled={!ready || busy} onClick={() => editOpening(account.key)}><i className="bi bi-pencil"/> {openings.some(row => row.payment_method === account.key) ? 'Edit opening balance' : 'Set opening balance'}</button>
                    </section>
                ))}
            </div>
            {opening && (
                <section className="hb-panel hb-opening-form">
                    <div className="hb-section-header"><div><h4>{methodLabel(opening.payment_method)} opening balance</h4><p>Enter money held before the transactions recorded in HustleBoard. Do not include money already recorded as income.</p></div></div>
                    <form onSubmit={saveOpening}>
                        <label className="form-label" htmlFor="opening-amount">Starting balance (KSh)</label>
                        <div className="hb-inline-form">
                            <input ref={openingInput} id="opening-amount" type="number" className="form-control" step="0.01" min="-9999999999.99" max="9999999999.99" value={opening.amount} onChange={e => setOpening({...opening, amount:e.target.value})} disabled={busy} required/>
                            <button className="btn hb-primary btn-primary" disabled={busy} type="submit">Save balance</button>
                            <button className="btn btn-outline-secondary" disabled={busy} type="button" onClick={() => setOpening(null)}>Cancel</button>
                        </div>
                    </form>
                </section>
            )}
            {summary.accounts.find(a => a.key === 'loan' && (a.income || a.expenses)) && <section className="hb-panel hb-loan-note"><i className="bi bi-journal-text"/><div><strong>Loan-tagged transactions</strong><small>Existing loan-tagged income and expenses remain included in the dashboard total, but are not a transfer account.</small></div><strong>{transactionReady ? money(summary.accounts.find(a => a.key === 'loan').balance) : '—'}</strong></section>}
            <div className="hb-transfer-layout">
                <section className="hb-panel">
                    <div className="hb-section-header"><div><h4>{editingId ? 'Edit transfer' : 'Record a transfer'}</h4><p>Record movement between your own accounts. The principal does not count as income or expenses. Any fee is an expense from the source account.</p></div></div>
                    <form onSubmit={saveTransfer} className="row g-3">
                        <div className="col-sm-6"><label className="form-label" htmlFor="transfer-source">From</label><select ref={transferInput} className="form-select" id="transfer-source" disabled={busy || !ready} value={transfer.source} onChange={e=>setTransfer({...transfer,source:e.target.value})}>{accountMethods.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</select></div>
                        <div className="col-sm-6"><label className="form-label" htmlFor="transfer-destination">To</label><select className="form-select" id="transfer-destination" disabled={busy || !ready} value={transfer.destination} onChange={e=>setTransfer({...transfer,destination:e.target.value})}>{accountMethods.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</select></div>
                        <div className="col-sm-6"><label htmlFor="transfer-amount" className="form-label">Amount (KSh)</label><input id="transfer-amount" type="number" className="form-control" min=".01" max="9999999999.99" step=".01" required disabled={busy || !ready} value={transfer.amount} onChange={e=>setTransfer({...transfer,amount:e.target.value})}/></div>
                        <div className="col-sm-6"><label htmlFor="transfer-fee" className="form-label">Fee (KSh)</label><input id="transfer-fee" type="number" className="form-control" min="0" max="9999999999.99" step=".01" required disabled={busy || !ready} value={transfer.fee} onChange={e=>setTransfer({...transfer,fee:e.target.value})}/></div>
                        <div className="col-sm-6"><label htmlFor="transfer-date" className="form-label">Date</label><input id="transfer-date" type="date" className="form-control" required disabled={busy || !ready} value={transfer.date} onChange={e=>setTransfer({...transfer,date:e.target.value})}/></div>
                        <div className="col-12"><label htmlFor="transfer-note" className="form-label">Note (optional)</label><input id="transfer-note" maxLength="200" className="form-control" placeholder="e.g. Cash withdrawal" disabled={busy || !ready} value={transfer.note} onChange={e=>setTransfer({...transfer,note:e.target.value})}/></div>
                        <div className="col-12 d-flex align-items-center gap-2"><button className="btn btn-primary hb-primary" type="submit" disabled={busy || !ready || transfer.source === transfer.destination}>{editingId ? 'Update transfer' : 'Record transfer'}</button>{editingId && <button type="button" className="btn btn-outline-secondary" onClick={resetTransfer} disabled={busy}>Cancel</button>}</div>
                        {transfer.source === transfer.destination && <small className="text-danger">Source and destination must be different.</small>}
                    </form>
                </section>
                <section className="hb-panel">
                    <div className="hb-section-header"><div><h4>Transfer history</h4><p>Movements between your accounts</p></div></div>
                    {!sortedTransfers.length && <div className="hb-empty"><span><i className="bi bi-arrow-left-right"/></span><p>{loading ? 'Loading transfers…' : accountReady ? 'No transfers recorded.' : 'Transfer history unavailable.'}</p></div>}
                    {sortedTransfers.map(row => (
                        <div className="hb-transfer-row" key={row.id}>
                            <span className="hb-transaction-icon transfer"><i className="bi bi-arrow-left-right"/></span>
                            <div><strong>{methodLabel(row.source)} <i className="bi bi-arrow-right"/> {methodLabel(row.destination)}</strong><small>{dateLabel(row.date)}{row.note ? ' · ' + row.note : ''}</small></div>
                            <div className="hb-transfer-end"><strong>{money(toCents(row.amount))}</strong>{toCents(row.fee)>0 && <small>Fee {money(toCents(row.fee))}</small>}<div><button className="hb-icon-action" aria-label="Edit transfer" title="Edit transfer" disabled={busy || !ready} onClick={() => editTransfer(row)}><i className="bi bi-pencil"/></button><button className="hb-icon-action hb-delete-action" aria-label="Delete transfer" title="Delete transfer" disabled={busy || !ready} onClick={() => deleteTransfer(row.id)}><i className="bi bi-trash"/></button></div></div>
                        </div>
                    ))}
                </section>
            </div>
        </div>
    );
}
