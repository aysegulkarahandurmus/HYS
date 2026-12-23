import { useState } from 'react';
import { apiFetch, setAccessToken } from '../apiClient';

export default function AuthPage({ mode, onAuthenticated }) {
    const [form, setForm] = useState({ userName: '', displayName: '', password: '' });
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [challengeToken, setChallengeToken] = useState('');
    const [twoFactorCode, setTwoFactorCode] = useState('');
    const isSetup = mode === 'setup';

    const submit = async (event) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            const endpoint = challengeToken
                ? 'two-factor/verify-login'
                : isSetup ? 'setup' : 'login';
            const body = challengeToken ? { challengeToken, code: twoFactorCode } : form;
            const response = await apiFetch(`https://localhost:7027/api/auth/${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'İşlem tamamlanamadı.');
            if (result.requiresTwoFactor) {
                setChallengeToken(result.challengeToken);
                setError('');
                return;
            }
            setAccessToken(result.token);
            onAuthenticated(result.user);
        } catch (requestError) {
            setError(requestError.message.includes('Failed to fetch')
                ? 'HYS API bağlantısı kurulamadı. Önce HYS API projesini başlatın.'
                : requestError.message);
        } finally {
            setBusy(false);
        }
    };

    const inputStyle = { width: '100%', boxSizing: 'border-box', marginTop: 6, padding: '10px 11px', border: '1px solid #cbd5e1', borderRadius: 7, font: 'inherit' };
    return (
        <main className="hys-auth-screen" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: '#f1f5f9', fontFamily: 'system-ui, sans-serif' }}>
            <form className="hys-auth-form" onSubmit={submit} style={{ width: 'min(420px, 100%)', boxSizing: 'border-box', padding: 28, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, boxShadow: '0 12px 36px #0f172a12' }}>
                <div style={{ marginBottom: 22 }}>
                    <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>HYS <span style={{ color: '#64748b', fontSize: 13, fontWeight: 400 }}>ERP</span></div>
                    <h1 style={{ margin: '18px 0 5px', fontSize: 21, color: '#0f172a' }}>{challengeToken ? 'Authenticator kodunu girin' : isSetup ? 'İlk yönetici hesabını oluştur' : 'Oturum aç'}</h1>
                    <p style={{ margin: 0, color: '#64748b', fontSize: 13, lineHeight: 1.5 }}>{challengeToken ? 'Authenticator kodunu veya daha önce kaydettiğiniz kurtarma kodlarından birini girin.' : isSetup ? 'Kurulum tamamlanınca açık kayıt kapatılır. Bu hesap tüm modülleri yönetebilir.' : 'Devam etmek için HYS kullanıcı bilgilerinizi girin.'}</p>
                </div>
                {!challengeToken && isSetup && <label style={{ display: 'block', marginBottom: 13, color: '#334155', fontSize: 13 }}>Ad Soyad<input required maxLength={100} autoComplete="name" value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} style={inputStyle} /></label>}
                {!challengeToken && <label style={{ display: 'block', marginBottom: 13, color: '#334155', fontSize: 13 }}>Kullanıcı adı<input required minLength={3} maxLength={60} autoComplete="username" value={form.userName} onChange={(event) => setForm({ ...form, userName: event.target.value })} style={inputStyle} /></label>}
                {!challengeToken && <label style={{ display: 'block', marginBottom: 16, color: '#334155', fontSize: 13 }}>Parola<input required minLength={isSetup ? 10 : undefined} maxLength={200} type="password" autoComplete={isSetup ? 'new-password' : 'current-password'} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} style={inputStyle} /></label>}
                {challengeToken && <label style={{ display: 'block', marginBottom: 16, color: '#334155', fontSize: 13 }}>Authenticator / kurtarma kodu<input required autoFocus autoComplete="one-time-code" maxLength={24} value={twoFactorCode} onChange={(event) => setTwoFactorCode(event.target.value.trim().slice(0, 24))} style={inputStyle} /></label>}
                {error && <div role="alert" style={{ marginBottom: 14, padding: 10, borderRadius: 7, background: '#fef2f2', color: '#b91c1c', fontSize: 13 }}>{error}</div>}
                <button type="submit" disabled={busy || (challengeToken && twoFactorCode.trim().length < 6)} style={{ width: '100%', padding: 11, border: 0, borderRadius: 7, background: busy ? '#94a3b8' : '#2563eb', color: '#fff', fontWeight: 650, cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Bekleyin…' : challengeToken ? 'Doğrula ve giriş yap' : isSetup ? 'Yönetici hesabını oluştur' : 'Giriş yap'}</button>
                {challengeToken && <button type="button" onClick={() => { setChallengeToken(''); setTwoFactorCode(''); setError(''); }} style={{ width: '100%', marginTop: 8, padding: 10, border: '1px solid #cbd5e1', borderRadius: 7, background: '#fff', color: '#334155', cursor: 'pointer' }}>Giriş bilgilerine dön</button>}
            </form>
        </main>
    );
}
