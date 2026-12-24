const TOKEN_KEY = 'hys.accessToken';
const LOCAL_API_ORIGIN = 'https://localhost:7027';

export const getAccessToken = () => window.sessionStorage.getItem(TOKEN_KEY) || '';
export const setAccessToken = (token) => window.sessionStorage.setItem(TOKEN_KEY, token);
export const clearAccessToken = () => window.sessionStorage.removeItem(TOKEN_KEY);

function resolveApiInput(input) {
    if (!import.meta.env.DEV || typeof input !== 'string' || !input.startsWith(`${LOCAL_API_ORIGIN}/`)) {
        return input;
    }

    return `${window.location.origin}${input.slice(LOCAL_API_ORIGIN.length)}`;
}

export async function apiFetch(input, init = {}) {
    const headers = new Headers(init.headers || {});
    const token = getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const response = await window.fetch(resolveApiInput(input), { ...init, headers });
    if (response.status === 401 && token) {
        clearAccessToken();
        window.dispatchEvent(new CustomEvent('hys:session-expired'));
    }
    return response;
}

export async function readApiJson(response, fallbackMessage) {
    const text = await response.text();
    if (!text) return null;

    try {
        return JSON.parse(text);
    } catch {
        const message = text.trim();
        if (message) throw new Error(message);
        throw new Error(fallbackMessage);
    }
}
