// @vitest-environment jsdom
import { render, fireEvent, screen, waitFor, cleanup } from '@testing-library/react';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';
import { Records } from '../src/pages/Finance.jsx';
import Statements from '../src/pages/Statements.jsx';
import * as api from '../src/services/api.js';

vi.mock('../src/services/api.js', () => ({
    getRecords: vi.fn(), saveRecord: vi.fn(), removeRecord: vi.fn(),
    extractStatementPDF:vi.fn(), previewImport:vi.fn(), confirmImport:vi.fn(),
    hasSession: vi.fn(), loginUser: vi.fn(), registerUser: vi.fn(), logout: vi.fn(),
    getTransactions: vi.fn(), getProfile: vi.fn(), addTransaction: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), updateProfile: vi.fn()
}));

beforeEach(() => {
    vi.clearAllMocks();
    api.hasSession.mockReturnValue(false);
    api.getTransactions.mockResolvedValue([]);
    api.getRecords.mockResolvedValue([]);
    api.getProfile.mockResolvedValue({username:'demo',first_name:'Demo'});
    window.scrollTo = vi.fn();
});
afterEach(cleanup);

it('logs in directly to dashboard even when previous URL is /budgets', async () => {
    history.replaceState({}, '', '/budgets');
    api.loginUser.mockResolvedValue({});
    render(<App/>);
    fireEvent.change(document.querySelector('input[name="username"]'), {target:{value:'demo'}});
    fireEvent.change(document.querySelector('input[name="password"]'), {target:{value:'password123'}});
    fireEvent.click(screen.getByRole('button', {name:'Sign In'}));
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard'));
    await screen.findByText('Financial overview');
    fireEvent.click(screen.getByRole('button', {name:'Logout'}));
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
});

it('shows a newly saved budget for another month and allows edit', async () => {
    const chosenMonth = '2027-02';
    api.saveRecord.mockResolvedValueOnce({id:9,category:'Food',month:chosenMonth+'-01',limit:'6000.00'});
    render(<Records kind="budgets" transactions={[]}/>);
    await waitFor(() => expect(screen.getByRole('button', {name:'Save budget'}).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Category'), {target:{value:' Food '}});
    fireEvent.change(screen.getByLabelText('Month', {exact:true}), {target:{value:chosenMonth}});
    fireEvent.change(screen.getByLabelText('Spending limit (KSh)'), {target:{value:'6000'}});
    fireEvent.click(screen.getByRole('button', {name:'Save budget'}));
    await screen.findByText('Budget added successfully.');
    expect(api.saveRecord).toHaveBeenCalledWith('budgets',{category:'Food',month:chosenMonth+'-01',limit:'6000'},null);
    expect(screen.getByLabelText('View budgets for').value).toBe(chosenMonth);
    expect(screen.getByRole('heading',{name:'Food'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Edit',exact:true}));
    expect(screen.getByLabelText('Month',{exact:true}).value).toBe(chosenMonth);
    fireEvent.change(screen.getByLabelText('Spending limit (KSh)'),{target:{value:'7000'}});
    api.saveRecord.mockResolvedValueOnce({id:9,category:'Food',month:chosenMonth+'-01',limit:'7000.00'});
    fireEvent.click(screen.getByRole('button',{name:'Update budget'}));
    await screen.findByText('Budget updated successfully.');
    expect(api.saveRecord).toHaveBeenLastCalledWith('budgets',{category:'Food',month:chosenMonth+'-01',limit:'7000'},9);
});

it('retains form entries and displays errors if budget saving fails', async () => {
    api.saveRecord.mockRejectedValueOnce(new Error('limit: Enter a positive limit.'));
    render(<Records kind="budgets" transactions={[]}/>);
    await waitFor(() => expect(screen.getByRole('button',{name:'Save budget'}).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Category'),{target:{value:'Rent'}});
    fireEvent.change(screen.getByLabelText('Spending limit (KSh)'),{target:{value:'7000'}});
    fireEvent.click(screen.getByRole('button',{name:'Save budget'}));
    await screen.findByText('Could not save budget: limit: Enter a positive limit.');
    expect(screen.getByLabelText('Category').value).toBe('Rent');
    expect(screen.getByLabelText('Spending limit (KSh)').value).toBe('7000');
});

it('requires row selection, validation and confirmation before saving PDF drafts', async () => {
    const draft={date:'2026-12-01',title:'Test item',transaction_type:'expense',amount:'10.00',fee:'1.00',payment_method:'mpesa',category:'Food',reference:'ABCD',description:''};
    api.extractStatementPDF.mockResolvedValue({rows:[draft],text:'Test statement'});
    api.previewImport.mockResolvedValue({rows:[{index:0,status:'ready',detail:'Ready'}],ready:1,duplicates:0,invalid:false});
    api.confirmImport.mockResolvedValue({committed:true,created:1,duplicates:0});
    const reload=vi.fn();
    window.confirm=vi.fn(()=>true);
    render(<Statements entries={[]} ready onImported={reload}/>);
    fireEvent.click(screen.getByRole('button',{name:'Import PDF'}));
    fireEvent.change(screen.getByLabelText('PDF file (max 10 MB)'),{target:{files:[new File(['test'],'sample.pdf',{type:'application/pdf'})]}});
    fireEvent.submit(screen.getByRole('button',{name:'Extract & review'}).closest('form'));
    await screen.findByLabelText('Select row 1');
    expect(screen.getByRole('button',{name:'Validate selected rows'}).disabled).toBe(true);
    expect(screen.getByRole('button',{name:'Confirm import'}).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Select row 1'));
    fireEvent.click(screen.getByRole('button',{name:'Validate selected rows'}));
    await waitFor(()=>expect(screen.getByRole('button',{name:'Confirm import'}).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Row 1 amount'),{target:{value:'11.00'}});
    expect(screen.getByRole('button',{name:'Confirm import'}).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button',{name:'Validate selected rows'}));
    await waitFor(()=>expect(screen.getByRole('button',{name:'Confirm import'}).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button',{name:'Confirm import'}));
    await screen.findByText('1 transaction(s) imported. 0 potential duplicates skipped.');
    expect(api.confirmImport).toHaveBeenCalledWith([{...draft,amount:'11.00'}]);
    expect(reload).toHaveBeenCalled();
});
