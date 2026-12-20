import axios from 'axios';

const sessionKey = 'hr-admin-session';
export const api = axios.create({ baseURL: '/api', timeout: 12000 });

export function getSession() {
    try {
        return JSON.parse(sessionStorage.getItem(sessionKey));
    } catch {
        return null;
    }
}

export function setSession(session) {
    if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
    else sessionStorage.removeItem(sessionKey);
    window.dispatchEvent(new Event('hr-session'));
}

api.interceptors.request.use(config => {
    if (config.url === '/auth/login') return config;
    const token = getSession()?.token;
    if (token) config.headers.set('Authorization', 'Bearer ' + token);
    return config;
});

api.interceptors.response.use(response => response, error => {
    const sent = error.config?.headers?.get?.('Authorization');
    if (error.response?.status === 401 && sent && sent === 'Bearer ' + getSession()?.token) {
        setSession(null);
    }
    return Promise.reject(error);
});

export async function login(credentials) {
    try {
        return await api.post('/auth/login', credentials);
    } catch (error) {
        if (error.response?.status !== 503 || error.response.data?.code !== 'HR_PROXY_RESET') throw error;
        await new Promise(resolve => setTimeout(resolve, 400));
        return api.post('/auth/login', credentials);
    }
}

export async function messageFor(error) {
    const data = error.response?.data;
    if (data instanceof Blob && data.type.includes('json')) {
        try { return JSON.parse(await data.text()).message || 'Download failed.'; } catch { return 'Download failed.'; }
    }
    if (data?.message) return data.message;
    if (!error.response || error.response.status >= 500) return 'Unable to reach the HR API. Check that the backend is running and try again.';
    return 'Request failed.';
}
