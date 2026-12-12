import { useState } from 'react';
import { apiFetch } from '../apiClient';

const API_URL = 'https://localhost:7027/api/userpreferences/appearance';
const SCHEMES = {
    blue: { label: 'Kurumsal mavi', color: '#2563EB' },
    teal: { label: 'Turkuaz', color: '#0F766E' },
    green: { label: 'Orman yeşili', color: '#15803D' },
    violet: { label: 'Mor', color: '#7C3AED' },
    amber: { label: 'Kehribar', color: '#B45309' },
};
const inputStyle = { padding: 9, border: '1px solid #cbd5e1', borderRadius: 6, font: 'inherit' };

export default function AppearanceSettingsPage({ value, onChange }) {
    const [draft, setDraft] = useState(value);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const updateDraft = (next) => {
        setDraft(next);
        onChange(next);
    };

    const chooseScheme = (colorScheme) => updateDraft({
        ...draft,
        colorScheme,
        accentColor: SCHEMES[colorScheme]?.color || draft.accentColor,
    });

    const save = async (event) => {
        event.preventDefault();
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(API_URL, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draft),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Görünüm ayarları kaydedilemedi.');
            setDraft(result); onChange(result); setNotice('Görünüm ayarlarınız kaydedildi.');
        } catch (saveError) { setError(saveError.message); }
        finally { setBusy(false); }
    };

    return (
        <main style={{ maxWidth: 920, margin: '0 auto', padding: '28px 32px', fontFamily: 'system-ui, sans-serif', color: '#0f172a' }}>
            <h1 style={{ margin: 0, fontSize: 23 }}>Görünüm ve Kişiselleştirme</h1>
            <p style={{ margin: '6px 0 20px', color: '#64748b', fontSize: 13 }}>Renk şemasını, aydınlık/karanlık temayı ve tablo yoğunluğunu kendinize göre ayarlayın.</p>
            {error && <div role="alert" style={{ marginBottom: 14, padding: 10, borderRadius: 7, background: '#fef2f2', color: '#b91c1c', fontSize: 13 }}>{error}</div>}
            {notice && <div role="status" style={{ marginBottom: 14, padding: 10, borderRadius: 7, background: '#ecfdf5', color: '#166534', fontSize: 13 }}>{notice}</div>}

            <form onSubmit={save} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 340px)', gap: 18, alignItems: 'start' }}>
                <section style={{ display: 'grid', gap: 16, padding: 18, border: '1px solid #e2e8f0', borderRadius: 9, background: '#fff' }}>
                    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                        Renk şeması
                        <select value={draft.colorScheme} onChange={(event) => chooseScheme(event.target.value)} style={inputStyle}>
                            {Object.entries(SCHEMES).map(([key, scheme]) => <option key={key} value={key}>{scheme.label}</option>)}
                            <option value="custom">Özel renk</option>
                        </select>
                    </label>
                    {draft.colorScheme === 'custom' && <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>Vurgu rengi<input type="color" value={draft.accentColor} onChange={(event) => updateDraft({ ...draft, accentColor: event.target.value })} style={{ width: 72, height: 40, padding: 3, border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff' }} /></label>}

                    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                        Tema
                        <select value={draft.theme} onChange={(event) => updateDraft({ ...draft, theme: event.target.value })} style={inputStyle}>
                            <option value="light">Aydınlık</option><option value="dark">Karanlık</option><option value="system">Windows temasını izle</option>
                        </select>
                    </label>
                    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                        Tablo ve liste yoğunluğu
                        <select value={draft.density} onChange={(event) => updateDraft({ ...draft, density: event.target.value })} style={inputStyle}>
                            <option value="comfortable">Rahat aralık</option><option value="compact">Daha fazla satır göster</option>
                        </select>
                    </label>
                    <button type="submit" disabled={busy} style={{ justifySelf: 'start', padding: '10px 14px', border: 0, borderRadius: 6, background: draft.accentColor, color: '#fff', fontWeight: 650, cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Kaydediliyor…' : 'Görünümü kaydet'}</button>
                </section>

                <aside style={{ padding: 18, border: '1px solid #cbd5e1', borderRadius: 9, background: draft.theme === 'dark' ? '#0f172a' : '#f8fafc', color: draft.theme === 'dark' ? '#e2e8f0' : '#0f172a' }}>
                    <strong style={{ display: 'block', marginBottom: 12 }}>Önizleme</strong>
                    <div style={{ padding: 14, borderRadius: 8, background: draft.theme === 'dark' ? '#1e293b' : '#fff', border: '1px solid #cbd5e1' }}>
                        <div style={{ fontSize: 12, color: draft.theme === 'dark' ? '#cbd5e1' : '#475569' }}>{draft.density === 'compact' ? 'Kompakt görünüm' : 'Rahat görünüm'}</div>
                        <button type="button" style={{ marginTop: 12, padding: '8px 11px', border: 0, borderRadius: 6, background: draft.accentColor, color: '#fff', fontWeight: 600 }}>Örnek işlem</button>
                    </div>
                    <p style={{ margin: '12px 0 0', fontSize: 11, lineHeight: 1.5, color: draft.theme === 'dark' ? '#cbd5e1' : '#64748b' }}>Ayarlar bu kullanıcı hesabında saklanır ve sonraki girişlerde de kullanılır.</p>
                </aside>
            </form>
        </main>
    );
}
