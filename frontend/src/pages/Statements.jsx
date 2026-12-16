import {useState} from 'react';
import {extractStatementPDF, previewImport, confirmImport} from '../services/api';
import {accountMethods, paymentMethods, money, toCents, methodLabel, entryLabel, isCredit, dateLabel, todayLocal} from '../utils/finance';
import {filterLedger, downloadCSV} from '../utils/statements';

const newDraft = method => ({date:todayLocal(),title:'',transaction_type:'expense',amount:'',fee:'0',payment_method:method,
    category:'Uncategorized',reference:'',description:''});
const stringifyIssue = detail => typeof detail === 'string' ? detail : Object.entries(detail || {}).map(([k,v])=>k+': '+(Array.isArray(v)?v.join(' '):String(v))).join(' · ');

function ImportPDF({onImported, onClose}) {
    const [file,setFile]=useState(null);
    const [account,setAccount]=useState('mpesa');
    const [password,setPassword]=useState('');
    const [text,setText]=useState('');
    const [drafts,setDrafts]=useState([]);
    const [preview,setPreview]=useState(null);
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState('');
    const [message,setMessage]=useState('');
    const [loaded,setLoaded]=useState(false);
    const [sequence,setSequence]=useState(0);
    const selected=drafts.filter(r=>r.selected);
    const data=selected.map(({key,selected,...row})=>row);
    function invalidate() {setPreview(null);setMessage('');setError('');}
    function edit(key,field,value) {
        invalidate();
        setDrafts(previous=>previous.map(row=>row.key===key?{...row,[field]:value}:row));
    }
    async function extract(event) {
        event.preventDefault();
        if (!file) {setError('Choose a PDF statement first.');return;}
        if (drafts.length && !window.confirm('Replace the current unsaved draft rows?')) return;
        setBusy(true);invalidate();
        try {
            const result=await extractStatementPDF(file,account,password);
            const rows=result.rows || [];
            setDrafts(rows.map((row,index)=>({...row,key:sequence+index,selected:false})));
            setSequence(sequence+rows.length);
            setText(result.text || '');
            setLoaded(true);
            setMessage(rows.length ? `${rows.length} possible entries found. Select only rows you have verified.` : 'No reliable rows could be suggested. Use the extracted text to add rows manually.');
        } catch(err) {setError(err.message);}
        finally {setPassword('');setBusy(false);}
    }
    async function check() {
        setBusy(true); invalidate();
        try { setPreview(await previewImport(data)); }
        catch(err) {setError(err.message);}
        finally {setBusy(false);}
    }
    async function commit() {
        if (!preview || preview.invalid || !preview.ready) return;
        if(!window.confirm(`Import ${preview.ready} validated transaction(s)? Existing potential duplicates will be skipped.`))return;
        setBusy(true);setError('');
        try {
            const result = await confirmImport(data);
            if (!result.committed) {setPreview(result);setError('Some rows need correction. Nothing was imported.');return;}
            const importedKeys = new Set(selected.map(r=>r.key));
            setDrafts(previous=>previous.filter(r=>!importedKeys.has(r.key)));
            setPreview(null);
            setMessage(`${result.created} transaction(s) imported. ${result.duplicates} potential duplicates skipped.`);
            await onImported();
        } catch(err) {setError(err.message);}
        finally {setBusy(false);}
    }
    const checks = new Map(preview?.rows.map(r=>[selected[r.index]?.key,r]) || []);
    return <section className="hb-panel hb-import-panel hb-no-print">
        <div className="hb-section-header"><div><h4>Import PDF statement</h4><p>The PDF is processed locally by your Django app. Only the selected, confirmed records are saved.</p></div><button className="hb-text-button" type="button" disabled={busy} onClick={()=>{if(!drafts.length||window.confirm('Discard unsaved import drafts?'))onClose();}}>Close <i className="bi bi-x-lg"/></button></div>
        <form className="hb-import-controls" onSubmit={extract}>
            <div><label htmlFor="statement-account" className="form-label">Statement account</label><select id="statement-account" className="form-select" disabled={busy} value={account} onChange={e=>setAccount(e.target.value)}>{accountMethods.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</select></div>
            <div><label htmlFor="statement-file" className="form-label">PDF file (max 10 MB)</label><input id="statement-file" type="file" accept=".pdf,application/pdf" className="form-control" disabled={busy} onChange={e=>setFile(e.target.files[0]||null)} required/></div>
            <div><label htmlFor="statement-password" className="form-label">PDF password (if needed)</label><input id="statement-password" type="password" autoComplete="off" className="form-control" value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></div>
            <button type="submit" className="btn btn-primary hb-primary" disabled={busy||!file}>{busy?'Working…':'Extract & review'}</button>
        </form>
        {error&&<div className="alert alert-danger mt-3 mb-0" role="alert">{error}</div>}
        {message&&<div className="alert alert-info mt-3 mb-0" role="status">{message}</div>}
        {loaded&&<>
            <div className="hb-review-note"><i className="bi bi-info-circle"/><div><strong>Review carefully before saving.</strong> Check every amount, date and direction against the original. Skip transfers between your own accounts and lending principal; record them on Accounts or Loans instead. Where fees are already included or listed separately, don't enter them again.</div></div>
            <details className="hb-extracted"><summary>View extracted statement text</summary><pre>{text}</pre></details>
            <div className="hb-section-header mt-3"><div><h4>Draft transactions</h4><p>{selected.length} selected · {drafts.length} drafts · select only verified income or expenses</p></div><button type="button" className="btn btn-outline-secondary btn-sm" disabled={busy||drafts.length>=500} onClick={()=>{invalidate();setDrafts(prev=>[...prev,{...newDraft(account),key:sequence,selected:false}]);setSequence(n=>n+1);}}> <i className="bi bi-plus-lg"/> Add row manually</button></div>
            {drafts.length>0&&<div className="table-responsive hb-draft-table"><table className="table align-middle"><thead><tr><th>Keep</th><th>Date / Account</th><th>Description / Reference</th><th>Type / Category</th><th>Principal / Fee (KSh)</th><th>Status</th></tr></thead><tbody>
                {drafts.map((row,index)=><tr key={row.key} className={row.selected?'hb-draft-selected':''}>
                    <td><input type="checkbox" className="form-check-input" aria-label={'Select row '+(index+1)} checked={row.selected} disabled={busy} onChange={e=>edit(row.key,'selected',e.target.checked)}/></td>
                    <td><input aria-label={'Row '+(index+1)+' date'} type="date" className="form-control form-control-sm" disabled={busy} value={row.date} onChange={e=>edit(row.key,'date',e.target.value)}/><select aria-label={'Row '+(index+1)+' account'} className="form-select form-select-sm mt-1" disabled={busy} value={row.payment_method} onChange={e=>edit(row.key,'payment_method',e.target.value)}>{accountMethods.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</select></td>
                    <td><input aria-label={'Row '+(index+1)+' title'} className="form-control form-control-sm" maxLength={100} value={row.title} onChange={e=>edit(row.key,'title',e.target.value)} disabled={busy}/><input aria-label={'Row '+(index+1)+' reference'} placeholder="Reference" className="form-control form-control-sm mt-1" maxLength={100} value={row.reference} onChange={e=>edit(row.key,'reference',e.target.value)} disabled={busy}/></td>
                    <td><select aria-label={'Row '+(index+1)+' type'} className="form-select form-select-sm" value={row.transaction_type} disabled={busy} onChange={e=>edit(row.key,'transaction_type',e.target.value)}><option value="income">Income</option><option value="expense">Expense</option></select><input aria-label={'Row '+(index+1)+' category'} className="form-control form-control-sm mt-1" maxLength={50} value={row.category} onChange={e=>edit(row.key,'category',e.target.value)} disabled={busy}/></td>
                    <td><input aria-label={'Row '+(index+1)+' amount'} type="number" min=".01" step=".01" className="form-control form-control-sm" value={row.amount} onChange={e=>edit(row.key,'amount',e.target.value)} disabled={busy}/><input aria-label={'Row '+(index+1)+' fee'} type="number" min="0" step=".01" className="form-control form-control-sm mt-1" value={row.fee} onChange={e=>edit(row.key,'fee',e.target.value)} disabled={busy}/></td>
                    <td><small className={checks.get(row.key)?.status==='invalid'?'text-danger':checks.get(row.key)?.status==='ready'?'text-success':'text-muted'}>{checks.has(row.key)?stringifyIssue(checks.get(row.key).detail):row.selected?'Needs validation':'Not selected'}</small><button type="button" className="hb-icon-action hb-delete-action d-block mt-1" aria-label={'Remove draft '+(index+1)} disabled={busy} onClick={()=>{invalidate();setDrafts(prev=>prev.filter(r=>r.key!==row.key));}}><i className="bi bi-x-lg"/></button></td>
                </tr>)}
            </tbody></table></div>}
            <div className="hb-import-footer">
                {preview&&<div role="status"><strong>{preview.ready} ready</strong> · {preview.duplicates} potential duplicates · {preview.invalid?'Fix invalid rows before importing':'Validation complete'}</div>}
                <button type="button" className="btn btn-outline-secondary" disabled={busy||!selected.length} onClick={check}>Validate selected rows</button>
                <button type="button" className="btn btn-primary hb-primary" disabled={busy||!preview||preview.invalid||!preview.ready} onClick={commit}>Confirm import</button>
            </div>
        </>}
    </section>;
}

export default function Statements({entries, ready, onImported}) {
    const [account,setAccount]=useState('all');
    const [from,setFrom]=useState('');
    const [to,setTo]=useState('');
    const [importOpen,setImportOpen]=useState(false);
    const valid=!from||!to||from<=to;
    const rows=valid?filterLedger(entries,{account,from,to}):[];
    const totals=rows.reduce((s,r)=>{s[isCredit(r)?'credit':'debit']+=toCents(r.amount);return s;},{credit:0,debit:0});
    return <div className="hb-statements" id="statement-print">
        <div className="hb-overview-header"><div><h1>Transaction statement</h1><p>Recorded account movements, including fees, transfers and lending principal.</p></div><div className="d-flex flex-wrap gap-2 hb-no-print"><button type="button" className="btn btn-outline-secondary" aria-label="Import PDF" disabled={!ready} onClick={()=>setImportOpen(true)}><i className="bi bi-file-earmark-arrow-up"/> Import PDF</button><button type="button" className="btn btn-primary hb-primary" disabled={!ready||!valid||!rows.length} onClick={()=>downloadCSV(rows)}><i className="bi bi-download"/> Export CSV</button><button type="button" className="btn btn-outline-secondary" disabled={!ready||!valid||!rows.length} onClick={()=>window.print()}><i className="bi bi-printer"/> Print / Save PDF</button></div></div>
        {importOpen&&<ImportPDF onImported={onImported} onClose={()=>setImportOpen(false)}/>}
        <div className="hb-panel hb-statement-filters hb-no-print">
            <div><label className="form-label" htmlFor="ledger-account">Account</label><select id="ledger-account" className="form-select" value={account} onChange={e=>setAccount(e.target.value)}><option value="all">All accounts</option>{paymentMethods.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</select></div>
            <div><label className="form-label" htmlFor="ledger-from">From date</label><input type="date" id="ledger-from" className="form-control" value={from} onChange={e=>setFrom(e.target.value)}/></div>
            <div><label className="form-label" htmlFor="ledger-to">To date</label><input type="date" id="ledger-to" className="form-control" value={to} onChange={e=>setTo(e.target.value)}/></div>
            <button type="button" className="btn btn-outline-secondary" onClick={()=>{setFrom('');setTo('');setAccount('all');}}>Reset filters</button>
        </div>
        {!valid&&<div className="alert alert-danger mt-3">From date must not be after To date.</div>}
        {!ready&&<div className="alert alert-warning mt-3">Financial activity is loading or unavailable. Export is disabled until records are loaded.</div>}
        <div className="record-summary hb-statement-summary">{[['Money in',totals.credit],['Money out',totals.debit],['Net movement',totals.credit-totals.debit]].map(([label,value])=><div className="hb-panel" key={label}><small>{label}</small><h3>{ready&&valid?money(value):'—'}</h3></div>)}</div>
        <section className="hb-panel hb-statement-records">
            <div className="hb-section-header"><div><h4>Statement entries</h4><p>{account==='all'?'All accounts':methodLabel(account)} · {from||to?`${from?dateLabel(from):'Beginning'} – ${to?dateLabel(to):'Present'}`:'All dates'} · {ready?rows.length:0} entries</p></div></div>
            <p className="hb-statement-note">These are recorded movements, not an official bank statement. Opening balances are excluded. In an all-account view a transfer has an outgoing and incoming entry, so its principal nets to zero.</p>
            {ready&&valid&&rows.length?<div className="table-responsive"><table className="table align-middle hb-statement-table"><thead><tr><th>Date</th><th>Movement</th><th>Account</th><th className="text-end">Debit</th><th className="text-end">Credit</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{dateLabel(row.date)}</td><td><strong>{row.title}</strong><small>{entryLabel(row.transaction_type)} · {row.category}{row.reference?' · '+row.reference:''}</small></td><td>{methodLabel(row.payment_method)}</td><td className="text-end hb-negative">{!isCredit(row)?money(toCents(row.amount)):'—'}</td><td className="text-end hb-positive">{isCredit(row)?money(toCents(row.amount)):'—'}</td></tr>)}</tbody></table></div>:<div className="hb-empty">{ready?'No entries match your filters.':'Loading statement…'}</div>}
        </section>
    </div>;
}
