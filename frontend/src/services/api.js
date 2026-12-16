import axios from 'axios';

const AUTH_URL = 'http://127.0.0.1:8000/api/';
const API_URL = AUTH_URL + 'transactions/';
const ACCESS_KEY = 'hustleboard_access';
const REFRESH_KEY = 'hustleboard_refresh';
let pendingRefresh = null;

export function getAccessToken() {
    return localStorage.getItem(ACCESS_KEY);
}

function getRefreshToken() {
    return localStorage.getItem(REFRESH_KEY);
}

export function hasSession() {
    return Boolean(getAccessToken() || getRefreshToken());
}

export function saveTokens(data) {
    localStorage.setItem(ACCESS_KEY, data.access);
    localStorage.setItem(REFRESH_KEY, data.refresh);
}

export function logout() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    pendingRefresh = null;
}

function expireSession(refreshToken, accessToken) {
    // A late response from an old session must not log out a newer login.
    if (getRefreshToken() !== refreshToken || getAccessToken() !== accessToken) return;
    logout();
    window.dispatchEvent(new Event('hustleboard:expired'));
}

function expiresSoon(token) {
    if (!token) return true;
    try {
        const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        return !Number.isFinite(payload.exp) || payload.exp * 1000 <= Date.now() + 30_000;
    } catch {
        return true;
    }
}

function errorMessage(err) {
    const data = err.response?.data;
    if (typeof data?.detail === 'string') return data.detail;
    if (data && typeof data === 'object') {
        return Object.entries(data).map(([field, messages]) =>
            `${field.replace(/_/g, ' ')}: ${Array.isArray(messages) ? messages.join(' ') : messages}`
        ).join(' ');
    }
    return err.message || 'Something went wrong. Please try again.';
}

async function refreshAccess(refreshToken) {
    if (!refreshToken || getRefreshToken() !== refreshToken) {
        throw new Error('Your session has ended. Please sign in again.');
    }

    // All simultaneous requests share a single refresh request.
    if (pendingRefresh?.token === refreshToken) return pendingRefresh.promise;

    const previousAccess = getAccessToken();
    const operation = { token: refreshToken };
    operation.promise = (async () => {
        try {
            const { data } = await axios.post(AUTH_URL + 'token/refresh/', { refresh: refreshToken });
            if (getRefreshToken() !== refreshToken) {
                throw new Error('Your session has changed. Please try again.');
            }
            if (typeof data.access !== 'string' || !data.access) {
                throw new Error('The server did not return a new access token. Please try again.');
            }
            localStorage.setItem(ACCESS_KEY, data.access);
            return data.access;
        } catch (err) {
            // Network/server errors are recoverable: keep the session and unsaved form.
            if ([400, 401, 403].includes(err.response?.status)) {
                expireSession(refreshToken, previousAccess);
                throw new Error('Your session has expired. Please sign in again.');
            }
            throw err;
        } finally {
            if (pendingRefresh === operation) pendingRefresh = null;
        }
    })();
    pendingRefresh = operation;
    return operation.promise;
}

async function request(url, options = {}) {
    const publicRoute = [AUTH_URL + 'token/', AUTH_URL + 'register/'].includes(url);
    const refreshToken = getRefreshToken();
    let token = publicRoute ? null : getAccessToken();

    function send(access) {
        return axios({
            url,
            method: options.method || 'GET',
            data: options.body,
            headers: {
                ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
                ...(access ? { Authorization: `Bearer ${access}` } : {}),
            },
        });
    }

    try {
        if (!publicRoute && refreshToken && expiresSoon(token)) {
            token = await refreshAccess(refreshToken);
        }
        if (!publicRoute && getRefreshToken() !== refreshToken) {
            throw new Error('Your session has changed. Please try again.');
        }

        let response;
        try {
            response = await send(token);
        } catch (err) {
            if (publicRoute || err.response?.status !== 401) throw err;

            if (!refreshToken || getRefreshToken() !== refreshToken) {
                expireSession(refreshToken, token);
                throw new Error('Your session has ended. Please sign in again.');
            }

            // A different request may already have refreshed this token.
            const currentAccess = getAccessToken();
            token = currentAccess && currentAccess !== token && !expiresSoon(currentAccess)
                ? currentAccess
                : await refreshAccess(refreshToken);

            if (getRefreshToken() !== refreshToken) {
                throw new Error('Your session has changed. Please try again.');
            }

            // Retry exactly once after an authentication rejection, never after a
            // timeout or network failure (which might have saved a POST already).
            try {
                response = await send(token);
            } catch (retryError) {
                if (retryError.response?.status === 401) expireSession(refreshToken, token);
                throw retryError;
            }
        }
        return response.status === 204 ? null : response.data;
    } catch (err) {
        throw new Error(errorMessage(err));
    }
}

export async function loginUser(credentials) {
    const data = await request(AUTH_URL + 'token/', { method: 'POST', body: credentials });
    saveTokens(data);
    return data;
}

export function registerUser(userData) {
    return request(AUTH_URL + 'register/', { method: 'POST', body: userData });
}

export function getTransactions() {
    return request(API_URL);
}

export function addTransaction(transaction) {
    return request(API_URL, { method: 'POST', body: transaction });
}

export function updateTransaction(id, transaction) {
    return request(`${API_URL}${id}/`, { method: 'PUT', body: transaction });
}

export function deleteTransaction(id) {
    return request(`${API_URL}${id}/`, { method: 'DELETE' });
}

export function getProfile() {
    return request(AUTH_URL + 'profile/');
}

export function updateProfile(profile) {
    return request(AUTH_URL + 'profile/', { method: 'PATCH', body: profile });
}

export function getRecords(kind) {
    return request(`${AUTH_URL}${kind}/`);
}

export function saveRecord(kind, data, id) {
    return request(`${AUTH_URL}${kind}/${id ? `${id}/` : ''}`, { method: id ? 'PUT' : 'POST', body: data });
}

export function removeRecord(kind, id) {
    return request(`${AUTH_URL}${kind}/${id}/`, { method: 'DELETE' });
}

export function extractStatementPDF(file, paymentMethod, password = '') {
    const body = new FormData();
    body.append('file', file);
    body.append('payment_method', paymentMethod);
    if (password) body.append('password', password);
    return request(API_URL + 'extract-pdf/', {method: 'POST', body});
}

export function previewImport(rows) {
    return request(API_URL + 'import-preview/', {method: 'POST', body: {rows}});
}

export function confirmImport(rows) {
    return request(API_URL + 'import-confirm/', {method: 'POST', body: {rows}});
}
