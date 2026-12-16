import {describe, expect, it} from 'vitest';
import {summarizeFinance, monthlyFlow, spendingByCategory} from '../src/utils/finance.js';

describe('financial reconciliation', () => {
    const openings = [{payment_method:'bank',amount:'20000.00'}, {payment_method:'cash',amount:'200.10'}];
    const transactions = [
        {transaction_type:'income',amount:'1000.00',payment_method:'bank',date:'2026-12-01'},
        {transaction_type:'expense',amount:'200.05',payment_method:'cash',category:'Food',date:'2026-12-05'},
        {transaction_type:'expense',amount:'15.05',payment_method:'mpesa',category:'food',date:'2026-12-06'},
        {transaction_type:'income',amount:'50.00',payment_method:'loan',date:'2026-11-20'},
    ];
    it('accounts for openings and moves money without changing combined balance or cash flow', () => {
        const before = summarizeFinance(transactions, openings, []);
        const after = summarizeFinance(transactions, openings, [{source:'bank',destination:'mpesa',amount:'3000.11'}]);
        expect(after.income).toBe(105000);
        expect(after.expenses).toBe(21510);
        expect(after.balance).toBe(before.balance);
        expect(after.accounts.reduce((sum,a)=>sum+a.balance,0)).toBe(after.balance);
        expect(after.accounts.find(a=>a.key==='bank').balance).toBe(1799989);
        expect(after.accounts.find(a=>a.key==='mpesa').balance).toBe(298506);
        expect(before.balance).toBe(2103500);
    });
    it('classifies months and combines differently cased categories', () => {
        const series = monthlyFlow(transactions,3,new Date(2026,11,16));
        expect(series.map(r=>r.key)).toEqual(['2026-10','2026-11','2026-12']);
        expect(series[2].income).toBe(100000);
        expect(series[2].expenses).toBe(21510);
        expect(spendingByCategory(transactions)).toEqual([{label:'Food', amount:21510}]);
    });
});

import {ledgerEntries, cashActivity, isCredit} from '../src/utils/finance.js';
import {statementCSV, filterLedger} from '../src/utils/statements.js';

describe('fees, principal and ledger statement', () => {
    const tx = [
        {id:1, title:'=SUM(2,3)', transaction_type:'income', amount:'1000.00', fee:'10.00', payment_method:'bank',category:'Salary',date:'2026-12-01'},
        {id:2, title:'Purchase', transaction_type:'expense', amount:'100.00', fee:'5.25',payment_method:'mpesa',category:'Food',date:'2026-12-02'},
    ];
    const transfer = [{id:1,source:'bank',destination:'mpesa',amount:'300.00',fee:'4.50',date:'2026-12-03'}];
    const lendings = [{id:1,borrower:'Test',amount:'200.00',fee:'2.00',payment_method:'mpesa',date:'2026-12-04',repayments:[
        {id:1,amount:'75.25',fee:'1.00',payment_method:'cash',date:'2026-12-05'}
    ]}];
    it('deducts each fee exactly once and treats principal as balance movements', () => {
        const summary = summarizeFinance(tx,[{payment_method:'cash',amount:'50.00'}],transfer,lendings);
        expect(summary.income).toBe(100000);
        expect(summary.expenses).toBe(12275);
        expect(summary.fees).toBe(2275);
        expect(summary.receivable).toBe(12475);
        expect(summary.balance).toBe(80250);
        expect(summary.accounts.reduce((n,a)=>n+a.balance,0)).toBe(summary.balance);
        expect(summary.accounts.find(a=>a.key==='bank').balance).toBe(68550);
        expect(summary.accounts.find(a=>a.key==='mpesa').balance).toBe(-725);
        expect(summary.accounts.find(a=>a.key==='cash').balance).toBe(12425);
        const activity = cashActivity(ledgerEntries(tx,transfer,lendings));
        expect(spendingByCategory(activity)).toEqual([{label:'Food',amount:10000},{label:'Transaction fees',amount:2275}]);
        expect(monthlyFlow(activity,1,new Date(2026,11,20))[0].expenses).toBe(12275);
    });
    it('exports filtered debit and credit entries with formula protection',()=>{
        const entries=ledgerEntries(tx,transfer,lendings);
        const net=entries.reduce((n,row)=>n+(isCredit(row)?1:-1)*Math.round(Number(row.amount)*100),0);
        expect(net).toBe(75250);
        const csv=statementCSV(entries);
        expect(csv).toContain('"\'=SUM(2,3)"');
        expect(csv).toContain('"Fee · Purchase"');
        expect(csv).toContain('"Transfer in"');
        expect(csv).toContain('"Principal received"');
        expect(filterLedger(entries,{account:'cash',from:'2026-12-05',to:'2026-12-05'}).length).toBe(2);
    });
});
