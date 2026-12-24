import { useEffect, useState } from 'react';
import { apiFetch, setAccessToken } from '../apiClient';
import ActionButton from '../components/ActionButton';

const AUTH_URL = 'https://localhost:7027/api/auth';
const inputStyle = { width: '100%', boxSizing: 'border-box', padding: '9px 10px', border: '1px solid #cbd5e1', borderRadius: 6, font: 'inherit' };
const buttonStyle = { padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer' };

export default function AccountSecurityPage() {
    const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
    const [setup, setSetup] = useState(null);
    const [recoveryCodes, setRecoveryCodes] = useState([]);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const loadStatus = async () => {
        const response = await apiFetch(`${AUTH_URL}/two-factor/status`);
        if (!response.ok) throw new Error('Güvenlik durumu alınamadı.');
        const result = await response.json();
        setTwoFactorEnabled(result.enabled === true);
    };

    useEffect(() => {
        const timeoutId = window.setTimeout(() => {
            loadStatus().catch((loadError) => setError(loadError.message));
        }, 0);
        return () => window.clearTimeout(timeoutId);
    }, []);

    const beginSetup = async (event) => {
        event.preventDefault();
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(`${AUTH_URL}/two-factor/setup`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ currentPassword }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Authenticator kurulumu başlatılamadı.');
            setSetup(result); setCurrentPassword(''); setCode('');
        } catch (requestError) { setError(requestError.message); }
        finally { setBusy(false); }
    };

    const enableTwoFactor = async (event) => {
        event.preventDefault();
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(`${AUTH_URL}/two-factor/enable`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Authenticator etkinleştirilemedi.');
            setAccessToken(result.token);
            setSetup(null); setCode(''); setTwoFactorEnabled(true);
            setRecoveryCodes(result.recoveryCodes || []);
            setNotice('Authenticator doğrulaması etkin. Bundan sonraki girişlerde uygulama kodu istenecek.');
        } catch (requestError) { setError(requestError.message); }
        finally { setBusy(false); }
    };

    const disableTwoFactor = async (event) => {
        event.preventDefault();
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(`${AUTH_URL}/two-factor/disable`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ currentPassword, code }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Authenticator devre dışı bırakılamadı.');
            setAccessToken(result.token);
            setCurrentPassword(''); setCode(''); setTwoFactorEnabled(false);
            setNotice('Authenticator doğrulaması kapatıldı.');
        } catch (requestError) { setError(requestError.message); }
        finally { setBusy(false); }
    };

    const changePassword = async (event) => {
        event.preventDefault();
        setError(''); setNotice('');
        if (newPassword !== confirmPassword) { setError('Yeni parola ve parola tekrarı aynı değil.'); return; }
        setBusy(true);
        try {
            const response = await apiFetch(`${AUTH_URL}/change-password`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ currentPassword, newPassword, code: twoFactorEnabled ? code : null }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Parola değiştirilemedi.');
            setAccessToken(result.token);
            setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setCode('');
            setNotice('Parolanız değiştirildi. Diğer oturumlar güvenlik nedeniyle kapatıldı.');
        } catch (requestError) { setError(requestError.message); }
        finally { setBusy(false); }
    };

    const copySecret = async () => {
        try { await navigator.clipboard.writeText(setup.secret); setNotice('Kurulum anahtarı panoya kopyalandı.'); }
        catch { setError('Panoya kopyalanamadı; anahtarı elle kopyalayın.'); }
    };

    const copyRecoveryCodes = async () => {
        try { await navigator.clipboard.writeText(recoveryCodes.join('\n')); setNotice('Kurtarma kodları panoya kopyalandı. Güvenli bir yerde saklayın.'); }
        catch { setError('Kopyalanamadı; kodları güvenli bir yere elle kaydedin.'); }
    };

    return (
        <main style={{ maxWidth: 880, margin: '0 auto', padding: '28px 32px', fontFamily: 'system-ui, sans-serif', color: '#0f172a' }}>
            <h1 style={{ margin: 0, fontSize: 23 }}>Hesap Güvenliği</h1>
            <p style={{ margin: '6px 0 20px', color: '#64748b', fontSize: 13 }}>Parolanızı ve Authenticator ile iki faktörlü girişinizi yönetin.</p>
            {error && <div role="alert" style={{ marginBottom: 14, padding: 10, borderRadius: 7, background: '#fef2f2', color: '#b91c1c', fontSize: 13 }}>{error}</div>}
            {notice && <div role="status" style={{ marginBottom: 14, padding: 10, borderRadius: 7, background: '#ecfdf5', color: '#166534', fontSize: 13 }}>{notice}</div>}

            <section style={{ marginBottom: 16, padding: 18, border: '1px solid #e2e8f0', borderRadius: 9, background: '#fff' }}>
                <h2 style={{ margin: '0 0 8px', fontSize: 17 }}>Authenticator doğrulaması</h2>
                <p style={{ margin: '0 0 14px', color: '#475569', fontSize: 13 }}>Durum: <strong style={{ color: twoFactorEnabled ? '#166534' : '#a16207' }}>{twoFactorEnabled ? 'Etkin' : 'Kapalı'}</strong></p>
                {!twoFactorEnabled && !setup && (
                    <form onSubmit={beginSetup} style={{ display: 'grid', gap: 9, maxWidth: 420 }}>
                        <label style={{ fontSize: 13 }}>Kurulumu doğrulamak için mevcut parolanız<input required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} style={{ ...inputStyle, display: 'block', marginTop: 5 }} /></label>
                        <button type="submit" disabled={busy} style={{ ...buttonStyle, justifySelf: 'start', background: '#2563eb', borderColor: '#2563eb', color: '#fff' }}>Kurulumu başlat</button>
                    </form>
                )}
                {setup && !twoFactorEnabled && (
                    <form onSubmit={enableTwoFactor} style={{ display: 'grid', gap: 10, maxWidth: 540 }}>
                        <ol style={{ margin: 0, paddingLeft: 20, color: '#334155', fontSize: 13, lineHeight: 1.7 }}>
                            <li>Microsoft Authenticator, Google Authenticator veya TOTP uyumlu uygulamada yeni hesap ekleyin.</li>
                            <li>Uygulama “kurulum anahtarı gir” seçeneği verirse aşağıdaki anahtarı kullanın. Hesap adı: <b>{setup.accountName}</b>, tür: zamana dayalı.</li>
                            <li>Uygulamanın ürettiği güncel 6 haneli kodu yazıp doğrulayın.</li>
                        </ol>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <code style={{ flex: 1, overflowWrap: 'anywhere', padding: 10, borderRadius: 6, background: '#f1f5f9', fontSize: 13 }}>{setup.secret}</code>
                            <button type="button" onClick={copySecret} style={buttonStyle}>Kopyala</button>
                        </div>
                        <details><summary style={{ cursor: 'pointer', fontSize: 12, color: '#475569' }}>Kurulum URI’sini göster</summary><code style={{ display: 'block', marginTop: 6, overflowWrap: 'anywhere', fontSize: 11 }}>{setup.otpauthUri}</code></details>
                        <label style={{ fontSize: 13 }}>Authenticator kodu<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} style={{ ...inputStyle, display: 'block', marginTop: 5 }} /></label>
                        <div style={{ display: 'flex', gap: 8 }}><button type="submit" disabled={busy || code.length !== 6} style={{ ...buttonStyle, background: '#15803d', borderColor: '#15803d', color: '#fff' }}>Kodu doğrula ve etkinleştir</button><ActionButton action="cancel" variant="secondary" onClick={() => { setSetup(null); setCode(''); }}>İptal</ActionButton></div>
                        <small style={{ color: '#64748b' }}>Kurulum anahtarı yalnızca ekranda gösterilir. Güvenli tutun ve başkalarıyla paylaşmayın.</small>
                    </form>
                )}
                {twoFactorEnabled && (
                    <form onSubmit={disableTwoFactor} style={{ display: 'grid', gap: 9, maxWidth: 420 }}>
                        <label style={{ fontSize: 13 }}>Authenticator’ı kapatmak için mevcut parolanız<input required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} style={{ ...inputStyle, display: 'block', marginTop: 5 }} /></label>
                        <label style={{ fontSize: 13 }}>Authenticator veya kurtarma kodu<input required autoComplete="one-time-code" maxLength={24} value={code} onChange={(event) => setCode(event.target.value.trim().slice(0, 24))} style={{ ...inputStyle, display: 'block', marginTop: 5 }} /></label>
                        <button type="submit" disabled={busy || code.trim().length < 6} style={{ ...buttonStyle, justifySelf: 'start', color: '#991b1b' }}>İki faktörlü doğrulamayı kapat</button>
                    </form>
                )}
            </section>

            <section style={{ padding: 18, border: '1px solid #e2e8f0', borderRadius: 9, background: '#fff' }}>
                <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>Parolayı değiştir</h2>
                <form onSubmit={changePassword} style={{ display: 'grid', gap: 10, maxWidth: 420 }}>
                    <label style={{ fontSize: 13 }}>Mevcut parola<input required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} style={{ ...inputStyle, display: 'block', marginTop: 5 }} /></label>
                    <label style={{ fontSize: 13 }}>Yeni parola (en az 10 karakter)<input required minLength={10} maxLength={200} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} style={{ ...inputStyle, display: 'block', marginTop: 5 }} /></label>
                    <label style={{ fontSize: 13 }}>Yeni parola tekrarı<input required minLength={10} maxLength={200} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} style={{ ...inputStyle, display: 'block', marginTop: 5 }} /></label>
                    {twoFactorEnabled && <label style={{ fontSize: 13 }}>Authenticator veya kurtarma kodu<input required autoComplete="one-time-code" maxLength={24} value={code} onChange={(event) => setCode(event.target.value.trim().slice(0, 24))} style={{ ...inputStyle, display: 'block', marginTop: 5 }} /></label>}
                    <button type="submit" disabled={busy || (twoFactorEnabled && code.trim().length < 6)} style={{ ...buttonStyle, justifySelf: 'start', background: '#2563eb', borderColor: '#2563eb', color: '#fff' }}>Parolayı güncelle</button>
                </form>
            </section>
            {recoveryCodes.length > 0 && (
                <section style={{ marginTop: 16, padding: 18, border: '1px solid #fbbf24', borderRadius: 9, background: '#fffbeb', color: '#78350f' }}>
                    <h2 style={{ margin: '0 0 8px', fontSize: 17 }}>Kurtarma kodlarınızı saklayın</h2>
                    <p style={{ margin: '0 0 12px', fontSize: 13 }}>Her kod yalnızca bir kez kullanılabilir. Bu ekranı kapatınca tekrar gösterilmez.</p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 7, marginBottom: 12 }}>{recoveryCodes.map((recoveryCode) => <code key={recoveryCode} style={{ padding: 7, borderRadius: 5, background: '#fff', textAlign: 'center' }}>{recoveryCode}</code>)}</div>
                    <button type="button" onClick={copyRecoveryCodes} style={buttonStyle}>Kurtarma kodlarını kopyala</button>
                    <button type="button" onClick={() => setRecoveryCodes([])} style={{ ...buttonStyle, marginLeft: 8 }}>Kaydettim, kapat</button>
                </section>
            )}
        </main>
    );
}
