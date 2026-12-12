const TOKEN_KEY = 'hys.accessToken';

export const getAccessToken = () => window.sessionStorage.getItem(TOKEN_KEY) || '';
export const setAccessToken = (token) => window.sessionStorage.setItem(TOKEN_KEY, token);
export const clearAccessToken = () => window.sessionStorage.removeItem(TOKEN_KEY);

export async function apiFetch(input, init = {}) {
    const headers = new Headers(init.headers || {});
    const token = getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const response = await window.fetch(input, { ...init, headers });
    if (response.status === 401 && token) {
        clearAccessToken();
        window.dispatchEvent(new CustomEvent('hys:session-expired'));
    }
    return response;
}
