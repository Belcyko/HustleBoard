import axios from "axios";

const API_URL = 'http://127.0.0.1:8000/api/transactions/';
const AUTH_URL = 'http://127.0.0.1:8000/api/';

export function getAccessToken() {
    return localStorage.getItem('hustleboard_access');
}

export function saveTokens(data) {
    localStorage.setItem('hustleboard_access', data.access);
    localStorage.setItem('hustleboard_refresh', data.refresh);
}

export function logout() {
    localStorage.removeItem('hustleboard_access');
    localStorage.removeItem('hustleboard_refresh');
}

async function request(url, options = {}) {
 const token = getAccessToken();
 const publicRoute = [`${AUTH_URL}token/`, `${AUTH_URL}register/`].includes(url);
 try {
  const response = await axios({url, method: options.method || 'GET', data: options.body, headers: {...(options.body instanceof FormData ? {} : {'Content-Type':'application/json'}), ...(token && !publicRoute ? {Authorization:`Bearer ${token}`} : {})}});
  return response.status === 204 ? null : response.data;
 } catch (err) {
  if (err.response?.status === 401 && token && !publicRoute && getAccessToken() === token) { logout(); window.dispatchEvent(new Event('hustleboard:expired')); }
  const data = err.response?.data;
  throw new Error(data?.detail || (data && typeof data === 'object' ? Object.values(data).flat().join(' ') : '') || err.message);
 }
}

export async function loginUser(credentials) {
    const data = await request(`${AUTH_URL}token/`, {
        method: 'POST',
        body: JSON.stringify(credentials),
    });

    saveTokens(data);
    return data;
}

export async function registerUser(userData) {
    return request(`${AUTH_URL}register/`, {
        method: 'POST',
        body: JSON.stringify(userData),
    });
}

export async function getTransactions() {
    return request(API_URL);
}

export async function addTransaction(transaction) {
    return request(API_URL, {
        method: 'POST',
        body: JSON.stringify(transaction),
    });
}

export async function updateTransaction(id, transaction) {
    return request(`${API_URL}${id}/`, {
        method: 'PUT',
        body: JSON.stringify(transaction),
    });
}

export async function deleteTransaction(id) {
    return request(`${API_URL}${id}/`, {
        method: 'DELETE',
    });
}

export async function getProfile() {
    return request('http://127.0.0.1:8000/api/profile/');
}

export async function updateProfile(profile) {
    return request('http://127.0.0.1:8000/api/profile/', {
        method: 'PATCH',
        body: profile instanceof FormData ? profile : JSON.stringify(profile),
    });
}
export function getRecords(kind) { return request(`${AUTH_URL}${kind}/`); }
export function saveRecord(kind, data, id) { return request(`${AUTH_URL}${kind}/${id ? `${id}/` : ''}`, {method: id ? 'PUT' : 'POST', body: JSON.stringify(data)}); }
export function removeRecord(kind, id) { return request(`${AUTH_URL}${kind}/${id}/`, {method:'DELETE'}); }
