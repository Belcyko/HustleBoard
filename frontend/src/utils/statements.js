import {entryLabel, isCredit, methodLabel, toCents} from './finance';

export function filterLedger(entries, {account = 'all', from = '', to = ''} = {}) {
    return entries.filter(row => (account === 'all' || row.payment_method === account)
        && (!from || row.date >= from) && (!to || row.date <= to))
        .sort((a,b) => b.date.localeCompare(a.date) || String(a.id).localeCompare(String(b.id)));
}

// Protect spreadsheet applications from formula-like input in user-entered text.
const csvCell = (value, text = true) => {
    let str = String(value ?? '');
    if (text && /^[\s\u0000-\u001f]*[=+\-@\t\r]/.test(str)) str = "'" + str;
    return '"' + str.replace(/"/g, '""') + '"';
};

export function statementCSV(entries) {
    const header = ['Date','Movement','Description','Category','Account','Reference','Debit (KSh)','Credit (KSh)','Note'];
    const rows = entries.map(row => {
        const principal = (toCents(row.amount) / 100).toFixed(2);
        const credit = isCredit(row);
        return [row.date,entryLabel(row.transaction_type),row.title,row.category,methodLabel(row.payment_method),row.reference || '',
            credit ? '' : principal, credit ? principal : '', row.description || ''].map((v,i)=>csvCell(v,i!==6&&i!==7)).join(',');
    });
    return '\ufeff' + [header.map(v=>csvCell(v)).join(','), ...rows].join('\r\n');
}

export function downloadCSV(entries) {
    const blob = new Blob([statementCSV(entries)], {type:'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'HustleBoard-statement.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
}
