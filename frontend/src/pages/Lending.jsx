import {useState, useRef} from 'react';
import {saveRecord, removeRecord} from '../services/api';
import {accountMethods, money, toCents, todayLocal, dateLabel, methodLabel} from '../utils/finance';

const blankLoan = () => ({borrower:'', amount:'', fee:'0', payment_method:'mpesa', date:todayLocal(), due_date:'', note:''});
const blankRepayment = id => ({lending:id, amount:'', fee:'0', payment_method:'mpesa', date:todayLocal(), note:''});
const remaining = loan => toCents(loan.amount) - (loan.repayments || []).reduce((n, row) => n + toCents(row.amount), 0);
const field = (key, label, type = 'text', required = true) => ({key, label, type, required});
const commonFields = [
    field('amount', 'Principal (KSh)', 'number'), field('fee', 'Fee paid (KSh)', 'number'),
    field('payment_method', 'Account', 'account'), field('date', 'Date', 'date'),
];
function Fields({fields, form, setForm, busy, prefix}) {
    return fields.map(({key,label,type,required}) => <div key={key} className={key === 'note' ? 'col-12' : 'col-sm-6'}>
        <label className="form-label" htmlFor={prefix+key}>{label}</label>
        {type === 'account' ? <select id={prefix+key} className="form-select" disabled={busy} value={form[key]} onChange={e => setForm({...form,[key]:e.target.value})}>
            {accountMethods.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}
        </select> : <input id={prefix+key} className="form-control" type={type} required={required} disabled={busy}
            min={type==='number' ? key==='fee' ? '0' : '.01' : undefined} max={type==='number' ? '9999999999.99' : undefined}
            step={type==='number' ? '.01' : undefined} maxLength={key==='note' ? 200 : key==='borrower' ? 100 : undefined}
            value={form[key] ?? ''} onChange={e => setForm({...form,[key]:e.target.value})}/>}
    </div>);
}

export default function Lending({lendings, ready, onReload}) {
    const [loan, setLoan] = useState(blankLoan);
    const [editId, setEditId] = useState(null);
    const [repayment, setRepayment] = useState(null);
    const [repayId, setRepayId] = useState(null);
    const [busy,setBusy] = useState(false);
    const [error,setError] = useState('');
    const [message,setMessage] = useState('');
    const formRef = useRef(null), repayRef = useRef(null);

    async function perform(fn, success) {
        setBusy(true); setError(''); setMessage('');
        try { await fn(); setMessage(success); await onReload(); }
        catch(err) { setError(err.message); }
        finally { setBusy(false); }
    }
    function resetLoan() { setLoan(blankLoan()); setEditId(null); }
    function edit(row) {
        setEditId(row.id); setLoan({borrower:row.borrower, amount:row.amount, fee:row.fee, payment_method:row.payment_method,
            date:row.date, due_date:row.due_date || '', note:row.note || ''});
        formRef.current?.scrollIntoView({behavior:'smooth',block:'start'});
    }
    function startRepayment(row, existing) {
        setRepayId(existing?.id || null);
        setRepayment(existing ? {lending:row.id, amount:existing.amount, fee:existing.fee, payment_method:existing.payment_method,
            date:existing.date, note:existing.note || ''} : blankRepayment(row.id));
        setTimeout(() => repayRef.current?.scrollIntoView({behavior:'smooth',block:'start'}), 0);
    }
    function submitLoan(e) {
        e.preventDefault();
        perform(async()=>{await saveRecord('lendings',{...loan, due_date:loan.due_date||null},editId); resetLoan();}, editId?'Lending record updated.':'Money lent recorded.');
    }
    function submitRepayment(e) {
        e.preventDefault();
        perform(async()=>{await saveRecord('lending-repayments',repayment,repayId); setRepayment(null); setRepayId(null);}, repayId?'Repayment updated.':'Repayment recorded.');
    }
    function remove(kind,id,label) {
        if(window.confirm('Delete '+label+'? Its effect on recorded balances will be reversed.')) perform(async()=>{
            await removeRecord(kind,id);
            if (kind==='lendings' && editId===id) resetLoan();
            if (kind==='lending-repayments' && repayId===id) {setRepayment(null);setRepayId(null);}
        },'Record deleted.');
    }
    const selected = lendings.find(row => row.id===repayment?.lending);
    const total = lendings.reduce((n,row)=>n+toCents(row.amount),0);
    const owed = lendings.reduce((n,row)=>n+remaining(row),0);
    return <div className="hb-lending">
        {!ready && <div className="alert alert-warning">Lending records are unavailable or loading. Refresh before making changes.</div>}
        <div className="hb-overview-header"><div><h1>Money lent</h1><p>Track principal owed back to you and repayments received.</p></div><button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={onReload}><i className="bi bi-arrow-clockwise"/> Refresh</button></div>
        <div className="record-summary">{[['Total lent',total],['Principal received',total-owed],['Still owed',owed]].map(([label,value])=><div className="hb-panel" key={label}><small>{label}</small><h3>{ready?money(value):'—'}</h3></div>)}</div>
        {error&&<div className="alert alert-danger" role="alert">{error}</div>}
        {message&&<div className="alert alert-success" role="status">{message}</div>}
        <div className="hb-lending-grid">
            <section className="hb-panel" ref={formRef}>
                <div className="hb-section-header"><div><h4>{editId?'Edit lending':'Record money lent'}</h4><p>Principal reduces the selected account balance, not income or expenses. Fees are expenses.</p></div></div>
                <form className="row g-3" onSubmit={submitLoan}>
                    <Fields fields={[field('borrower','Borrower'),...commonFields,field('due_date','Due date (optional)','date',false),field('note','Note (optional)','text',false)]} form={loan} setForm={setLoan} busy={busy||!ready} prefix="lending-"/>
                    <div className="col-12 d-flex flex-wrap gap-2"><button className="btn btn-primary hb-primary" disabled={busy||!ready} type="submit">{editId?'Update lending':'Record lending'}</button>{editId&&<button type="button" className="btn btn-outline-secondary" onClick={resetLoan} disabled={busy}>Cancel</button>}</div>
                </form>
            </section>
            <section className="hb-panel">
                <div className="hb-section-header"><div><h4>People who owe you</h4><p>Record each principal repayment separately. Any interest received is separate income.</p></div></div>
                {ready&&!lendings.length&&<div className="hb-empty">No lending recorded.</div>}
                {lendings.map(row=>{
                    const balance=remaining(row), paid=toCents(row.amount)-balance;
                    return <article className="hb-lending-record" key={row.id}>
                        <div className="hb-lending-heading"><div><strong>{row.borrower}</strong><small>{dateLabel(row.date)} · {methodLabel(row.payment_method)}{row.due_date?' · Due '+dateLabel(row.due_date):''}</small></div><div><strong>{money(balance)}</strong><small>{balance===0?'Paid':row.due_date&&row.due_date<todayLocal()?'Overdue':'Outstanding'}</small></div></div>
                        <div className="progress my-2"><div className="progress-bar bg-success" style={{width:100*paid/toCents(row.amount)+'%'}}/></div>
                        <small className="text-muted">Lent {money(toCents(row.amount))} · Received {money(paid)}{toCents(row.fee)>0?' · Fee '+money(toCents(row.fee)):''}</small>
                        <div className="hb-lending-actions">{balance>0&&<button type="button" className="btn btn-sm btn-primary" disabled={busy||!ready} onClick={()=>startRepayment(row)}>Record repayment</button>}<button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy||!ready} onClick={()=>edit(row)}>Edit</button><button type="button" className="btn btn-sm btn-outline-danger" disabled={busy||!ready||row.repayments.length>0} title={row.repayments.length?'Delete repayments first':'Delete lending'} onClick={()=>remove('lendings',row.id,'lending record')}>Delete</button></div>
                        {row.repayments.map(r=><div className="hb-lending-payment" key={r.id}><div><strong>{money(toCents(r.amount))}</strong><small>{dateLabel(r.date)} · {methodLabel(r.payment_method)}{toCents(r.fee)>0?' · Fee '+money(toCents(r.fee)):''}</small></div><div><button type="button" className="hb-icon-action" aria-label="Edit repayment" disabled={busy||!ready} onClick={()=>startRepayment(row,r)}><i className="bi bi-pencil"/></button><button type="button" className="hb-icon-action hb-delete-action" aria-label="Delete repayment" disabled={busy||!ready} onClick={()=>remove('lending-repayments',r.id,'repayment')}><i className="bi bi-trash"/></button></div></div>)}
                    </article>;
                })}
            </section>
        </div>
        {repayment&&selected&&<section ref={repayRef} className="hb-panel mt-3"><div className="hb-section-header"><div><h4>{repayId?'Edit repayment':'Record repayment'} · {selected.borrower}</h4><p>Remaining principal {money(remaining(selected))}. Enter principal received before any fee. Record interest separately as income.</p></div></div>
            <form className="row g-3" onSubmit={submitRepayment}><Fields fields={[...commonFields,field('note','Note (optional)','text',false)]} form={repayment} setForm={setRepayment} busy={busy||!ready} prefix="repayment-"/>
                <div className="col-12 d-flex gap-2"><button type="submit" disabled={busy||!ready} className="btn btn-primary hb-primary">{repayId?'Update repayment':'Save repayment'}</button><button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={()=>{setRepayment(null);setRepayId(null);}}>Cancel</button></div>
            </form>
        </section>}
    </div>;
}
