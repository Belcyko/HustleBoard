// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import axios from 'axios';
import { addTransaction, getTransactions, getProfile, getAccessToken, saveTokens, logout } from '../src/services/api.js';

const jwt = (seconds, tag = '') => 'header.' + btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds, tag })) + '.signature';
const response = (config, data, status = 200) => ({ config, data, status, statusText: 'OK', headers: {} });
function reject(config, status, data) {
    let error = new Error('request rejected');
    if (status) error.response = response(config, data, status);
    return Promise.reject(error);
}
const transaction = { title: 'Sample', amount: '100.00' };

describe('JWT renewal and request retry', () => {
    beforeEach(() => { logout(); });

    it('refreshes expired tokens once for concurrent reads and writes', async () => {
        let refreshes = 0;
        let saves = 0;
        const newToken = jwt(1800, 'new');
        saveTokens({access: jwt(-10), refresh: 'valid-refresh'});
        axios.defaults.adapter = async config => {
            if (config.url.endsWith('token/refresh/')) {
                refreshes++;
                expect(JSON.parse(config.data).refresh).toBe('valid-refresh');
                await new Promise(resolve => setTimeout(resolve, 20));
                return response(config, { access: newToken });
            }
            expect(config.headers.Authorization).toBe('Bearer ' + newToken);
            if (config.method === 'post') { saves++; return response(config, { ...transaction, id: 1 }, 201); }
            return response(config, []);
        };
        const [saved] = await Promise.all([addTransaction(transaction), getProfile(), getTransactions()]);
        expect(saved.id).toBe(1);
        expect(refreshes).toBe(1);
        expect(saves).toBe(1);
        expect(getAccessToken()).toBe(newToken);
    });

    it('refreshes and retries exactly once after an unexpected 401', async () => {
        const old = jwt(1800, 'old');
        const updated = jwt(1800, 'new');
        saveTokens({access: old, refresh: 'valid'});
        let attempts = 0;
        axios.defaults.adapter = async config => {
            if (config.url.endsWith('token/refresh/')) return response(config, { access: updated });
            attempts++;
            if (config.headers.Authorization === 'Bearer ' + old) return reject(config, 401, {detail:'Expired'});
            return response(config, {id: 1}, 201);
        };
        expect((await addTransaction(transaction)).id).toBe(1);
        expect(attempts).toBe(2);
    });

    it('keeps user signed in if a token renewal fails due to a server outage', async () => {
        const old = jwt(-100);
        saveTokens({access: old, refresh: 'valid'});
        axios.defaults.adapter = config => reject(config, 503, {detail:'Temporarily unavailable'});
        await expect(addTransaction(transaction)).rejects.toThrow('Temporarily unavailable');
        expect(getAccessToken()).toBe(old);
        expect(localStorage.getItem('hustleboard_refresh')).toBe('valid');
    });

    it('clears tokens if the refresh token really is invalid', async () => {
        saveTokens({access: jwt(-100), refresh: 'invalid'});
        let expired = 0;
        const listener = () => expired++;
        window.addEventListener('hustleboard:expired', listener);
        axios.defaults.adapter = config => reject(config, 401, {detail:'Invalid refresh'});
        await expect(addTransaction(transaction)).rejects.toThrow('expired');
        expect(getAccessToken()).toBeNull();
        expect(expired).toBe(1);
        window.removeEventListener('hustleboard:expired', listener);
    });

    it('does not replay a POST after a network failure', async () => {
        const old = jwt(1800);
        saveTokens({access: old, refresh: 'valid'});
        let attempts = 0;
        axios.defaults.adapter = config => { attempts++; return reject(config, null); };
        await expect(addTransaction(transaction)).rejects.toThrow();
        expect(attempts).toBe(1);
        expect(getAccessToken()).toBe(old);
    });

    it('does not restore credentials if user logs out during a refresh', async () => {
        saveTokens({access: jwt(-10), refresh: 'valid'});
        let finish;
        axios.defaults.adapter = config => new Promise(resolve => { finish = () => resolve(response(config, {access:jwt(1800)})); });
        const pending = addTransaction(transaction);
        logout();
        finish();
        await expect(pending).rejects.toThrow('session has changed');
        expect(getAccessToken()).toBeNull();
        expect(localStorage.getItem('hustleboard_refresh')).toBeNull();
    });
});
