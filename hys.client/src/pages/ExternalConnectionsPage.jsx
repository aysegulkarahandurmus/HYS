import { apiFetch } from '../apiClient';
import { useEffect, useState } from 'react';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from '../components/ActionButton';

const API_URL = 'https://localhost:7027/api/externalconnections';

const emptyForm = {
    id: null,
    name: '',
    type: 'SqlServer',
    isActive: true,
    settings: {
        server: '', database: '', username: '', password: '',
        useIntegratedSecurity: false, encrypt: true, trustServerCertificate: false,
        baseUrl: '', authType: 'None', authHeaderName: 'X-API-Key', credential: '',
    },
    hasSecret: false,
};

function ExternalConnectionsPage() {
    const [profiles, setProfiles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [form, setForm] = useState(emptyForm);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [inspectProfile, setInspectProfile] = useState(null);
    const [sourceObjects, setSourceObjects] = useState([]);
    const [selectedObject, setSelectedObject] = useState('');
    const [apiPath, setApiPath] = useState('');
    const [sourcePreview, setSourcePreview] = useState(null);
    const [inspecting, setInspecting] = useState(false);

    const fetchProfiles = async () => {
        try {
            setError('');
            const response = await apiFetch(API_URL);
            if (!response.ok) throw new Error('Bağlantı tanımları alınamadı.');
            setProfiles(await response.json());
        } catch (fetchError) {
            setError(fetchError.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timeoutId = window.setTimeout(fetchProfiles, 0);
        return () => window.clearTimeout(timeoutId);
    }, []);

    const updateSetting = (key, value) => setForm((current) => ({
        ...current,
        settings: { ...current.settings, [key]: value },
    }));

    const openNew = () => {
        if (!hasPermission('integrations.create')) return;
        setError('');
        setMessage('');
        setForm({ ...emptyForm, settings: { ...emptyForm.settings } });
        setIsEditorOpen(true);
    };

    const openEdit = (profile) => {
        if (!hasPermission('integrations.update')) return;
        setError('');
        setMessage('');
        setForm({
            id: profile.id,
            name: profile.name,
            type: profile.type,
            isActive: profile.isActive,
            settings: { ...emptyForm.settings, ...profile.settings, password: '', credential: '' },
            hasSecret: profile.settings?.hasPassword || profile.settings?.hasCredential || false,
        });
        setIsEditorOpen(true);
    };

    const handleSave = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError('');
        setMessage('');

        const requestBody = {
            name: form.name,
            type: form.type,
            isActive: form.isActive,
            settings: form.settings,
        };

        try {
            const response = await apiFetch(form.id ? `${API_URL}/${form.id}` : API_URL, {
                method: form.id ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody),
            });
            if (!response.ok) throw new Error((await response.text()) || 'Bağlantı kaydedilemedi.');
            setIsEditorOpen(false);
            setMessage('Bağlantı tanımı kaydedildi.');
            await fetchProfiles();
        } catch (saveError) {
            setError(saveError.message);
        } finally {
            setSaving(false);
        }
    };

    const testConnection = async (profile) => {
        setMessage('');
        setError('');
        setProfiles((current) => current.map((item) => item.id === profile.id ? { ...item, testing: true } : item));
        try {
            const response = await apiFetch(`${API_URL}/${profile.id}/test`, { method: 'POST' });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || 'Bağlantı testi başarısız.');
            setMessage(`${profile.name}: ${result.message}`);
            await fetchProfiles();
        } catch (testError) {
            setError(`${profile.name}: ${testError.message}`);
            await fetchProfiles();
        }
    };

    const deleteProfile = async (profile) => {
        if (!window.confirm(`“${profile.name}” bağlantı tanımını silmek istiyor musun?`)) return;
        setError('');
        setMessage('');
        try {
            const response = await apiFetch(`${API_URL}/${profile.id}`, { method: 'DELETE' });
            if (!response.ok) throw new Error('Bağlantı silinemedi.');
            setMessage('Bağlantı tanımı silindi.');
            await fetchProfiles();
        } catch (deleteError) {
            setError(deleteError.message);
        }
    };

    const inspectSource = async (profile) => {
        setInspectProfile(profile);
        setSourceObjects([]);
        setSelectedObject('');
        setApiPath('');
        setSourcePreview(null);
        setError('');
        if (profile.type !== 'SqlServer') return;

        setInspecting(true);
        try {
            const response = await apiFetch(`${API_URL}/${profile.id}/objects`);
            const result = await response.json();
            if (!response.ok) throw new Error(result.title || result || 'Kaynak tabloları okunamadı.');
            setSourceObjects(result);
        } catch (inspectError) {
            setError(typeof inspectError.message === 'string' ? inspectError.message : 'Kaynak tabloları okunamadı.');
        } finally {
            setInspecting(false);
        }
    };

    const previewSource = async () => {
        if (!inspectProfile) return;
        const query = inspectProfile.type === 'SqlServer'
            ? `schema=${encodeURIComponent(selectedObject.split('::')[0] || '')}&table=${encodeURIComponent(selectedObject.split('::')[1] || '')}`
            : `path=${encodeURIComponent(apiPath)}`;
        setInspecting(true);
        setSourcePreview(null);
        setError('');
        try {
            const response = await apiFetch(`${API_URL}/${inspectProfile.id}/preview?${query}`);
            const result = await response.json();
            if (!response.ok) throw new Error(typeof result === 'string' ? result : result.title || 'Kaynak verisi alınamadı.');
            setSourcePreview(result);
        } catch (previewError) {
            setError(previewError.message || 'Kaynak verisi alınamadı.');
        } finally {
            setInspecting(false);
        }
    };

    const cardStyle = { padding: '20px', border: '1px solid #e2e8f0', borderRadius: '9px', background: '#fff' };
    const inputStyle = { width: '100%', boxSizing: 'border-box', padding: '9px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b' };
    const labelStyle = { display: 'block', marginBottom: '5px', color: '#334155', fontSize: '13px', fontWeight: 600 };
    const fieldStyle = { marginBottom: '13px' };
    const primaryButtonStyle = { padding: '9px 14px', border: 0, borderRadius: '6px', background: '#2563eb', color: '#fff', fontWeight: 600, cursor: 'pointer' };
    const secondaryButtonStyle = { padding: '8px 11px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer' };

    return (
        <div style={{ minHeight: 'calc(100vh - 56px)', padding: '28px min(4vw, 40px)', background: '#f8fafc', color: '#1e293b' }}>
            <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap', paddingBottom: '14px', marginBottom: '16px', borderBottom: '2px solid #e2e8f0' }}>
                    <div>
                        <h1 style={{ margin: 0, fontSize: '23px', color: '#0f172a' }}>ERP / API Bağlantı Tanımları</h1>
                        <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '13px' }}>Kaynak bağlantıyı tanımlayın, erişimi deneyin; parolalar API yanıtlarında gösterilmez.</p>
                    </div>
                    <ActionButton action="add" onClick={openNew} disabled={!hasPermission('integrations.create')}>Yeni Bağlantı</ActionButton>
                </div>

                {error && <div role="alert" style={{ padding: '11px 13px', marginBottom: '12px', borderRadius: '7px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
                {message && <div role="status" style={{ padding: '11px 13px', marginBottom: '12px', borderRadius: '7px', background: '#dcfce7', color: '#166534' }}>{message}</div>}

                <div style={{ ...cardStyle, marginBottom: '14px', background: '#eff6ff', borderColor: '#bfdbfe', color: '#1e3a8a', fontSize: '13px', lineHeight: 1.6 }}>
                    SQL Server kaynak tablolarını listeleyip 50 satıra kadar önizleyebilir, REST API yanıtını inceleyebilirsin. HYS alanlarına eşleştirerek içeri aktarma sonraki adımda eklenecek.
                </div>

                {loading ? <div style={cardStyle}>Bağlantı tanımları yükleniyor...</div> : profiles.length === 0 ? (
                    <div style={{ ...cardStyle, padding: '38px 20px', textAlign: 'center', color: '#64748b' }}>
                        Henüz bağlantı tanımı yok. Başlamak için “Yeni Bağlantı” düğmesine tıklayın.
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {profiles.map((profile) => (
                            <article key={profile.id} style={{ ...cardStyle, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
                                <div style={{ minWidth: '220px', flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        <strong>{profile.name}</strong>
                                        <span style={{ padding: '2px 7px', borderRadius: '999px', background: profile.type === 'SqlServer' ? '#dbeafe' : '#ede9fe', color: profile.type === 'SqlServer' ? '#1d4ed8' : '#6d28d9', fontSize: '11px', fontWeight: 700 }}>{profile.type === 'SqlServer' ? 'SQL Server' : 'REST API'}</span>
                                        <span style={{ color: profile.isActive ? '#15803d' : '#64748b', fontSize: '12px' }}>{profile.isActive ? 'Aktif' : 'Pasif'}</span>
                                    </div>
                                    <div style={{ marginTop: '5px', color: '#64748b', fontSize: '12px' }}>
                                        {profile.type === 'SqlServer' ? `${profile.settings.server} · ${profile.settings.database}` : profile.settings.baseUrl}
                                        {profile.lastTestedAt && <span> · Son test: {profile.lastTestSucceeded ? 'Başarılı' : 'Başarısız'}</span>}
                                    </div>
                                    {profile.lastTestMessage && <div style={{ marginTop: '3px', color: profile.lastTestSucceeded ? '#15803d' : '#b91c1c', fontSize: '12px' }}>{profile.lastTestMessage}</div>}
                                </div>
                                <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
                                    <button type="button" onClick={() => testConnection(profile)} disabled={profile.testing || !hasPermission('integrations.test')} style={secondaryButtonStyle}>{profile.testing ? 'Test ediliyor…' : 'Bağlantıyı Dene'}</button>
                                    <button type="button" onClick={() => inspectSource(profile)} style={secondaryButtonStyle}>Kaynağı İncele</button>
                                    <ActionButton action="edit" variant="edit" disabled={!hasPermission('integrations.update')} onClick={() => openEdit(profile)}>Düzenle</ActionButton>
                                    <ActionButton action="delete" variant="danger" disabled={!hasPermission('integrations.delete')} onClick={() => deleteProfile(profile)}>Sil</ActionButton>
                                </div>
                            </article>
                        ))}
                    </div>
                )}

                {inspectProfile && (
                    <section style={{ ...cardStyle, marginTop: '14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
                            <h2 style={{ margin: 0, fontSize: '18px' }}>{inspectProfile.name} · Kaynak Önizleme</h2>
                            <button type="button" onClick={() => { setInspectProfile(null); setSourcePreview(null); }} style={secondaryButtonStyle}>Kapat</button>
                        </div>
                        {inspectProfile.type === 'SqlServer' ? (
                            <>
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <select value={selectedObject} onChange={(event) => setSelectedObject(event.target.value)} style={{ ...inputStyle, flex: '1 1 280px' }}>
                                        <option value="">{inspecting && sourceObjects.length === 0 ? 'Tablolar yükleniyor…' : 'Şema ve tablo seçin'}</option>
                                        {sourceObjects.map((item) => <option key={`${item.schema}::${item.name}`} value={`${item.schema}::${item.name}`}>{item.schema}.{item.name} · {item.columns.length} sütun</option>)}
                                    </select>
                                    <button type="button" onClick={previewSource} disabled={!selectedObject || inspecting} style={primaryButtonStyle}>{inspecting ? 'Yükleniyor…' : '50 Satır Önizle'}</button>
                                </div>
                                {selectedObject && <div style={{ marginTop: '8px', color: '#64748b', fontSize: '12px' }}>{sourceObjects.find((item) => `${item.schema}::${item.name}` === selectedObject)?.columns.map((column) => `${column.name} (${column.dataType})`).join(' · ')}</div>}
                                {sourcePreview && <div style={{ overflow: 'auto', maxHeight: '420px', marginTop: '12px', border: '1px solid #e2e8f0', borderRadius: '6px' }}><table style={{ borderCollapse: 'collapse', minWidth: '100%', fontSize: '12px' }}><thead><tr style={{ position: 'sticky', top: 0, background: '#f1f5f9' }}>{sourcePreview.columns.map((column) => <th key={column} style={{ padding: '8px', borderBottom: '1px solid #cbd5e1', textAlign: 'left', whiteSpace: 'nowrap' }}>{column}</th>)}</tr></thead><tbody>{sourcePreview.rows.map((row, rowIndex) => <tr key={rowIndex}>{sourcePreview.columns.map((column) => <td key={column} style={{ maxWidth: '260px', padding: '7px 8px', borderBottom: '1px solid #e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row[column] == null ? '' : String(row[column])}>{row[column] == null ? '' : typeof row[column] === 'object' ? JSON.stringify(row[column]) : String(row[column])}</td>)}</tr>)}</tbody></table></div>}
                            </>
                        ) : (
                            <>
                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                    <input value={apiPath} onChange={(event) => setApiPath(event.target.value)} style={{ ...inputStyle, flex: '1 1 280px' }} placeholder="Göreli adres, örn. api/items" />
                                    <button type="button" onClick={previewSource} disabled={inspecting} style={primaryButtonStyle}>{inspecting ? 'Yükleniyor…' : 'API Yanıtını Getir'}</button>
                                </div>
                                <p style={{ margin: '7px 0 0', color: '#64748b', fontSize: '12px' }}>Yalnızca kayıtlı API sunucusuna ait göreli adres kullanılabilir. Yanıt üst sınırı 1 MB.</p>
                                {sourcePreview && <pre style={{ maxHeight: '420px', overflow: 'auto', marginTop: '12px', padding: '12px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0', fontSize: '12px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(sourcePreview, null, 2)}</pre>}
                            </>
                        )}
                    </section>
                )}
            </div>

            {isEditorOpen && (
                <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsEditorOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', padding: '18px', background: '#0f172a80' }}>
                    <form onSubmit={handleSave} style={{ width: 'min(620px, 96vw)', maxHeight: '92vh', overflowY: 'auto', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{form.id ? 'Bağlantıyı Düzenle' : 'Yeni Bağlantı'}</h2>
                        <div style={fieldStyle}>
                            <label style={labelStyle}>Bağlantı adı</label>
                            <input required maxLength={100} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} style={inputStyle} placeholder="Örn. Merkez ERP" />
                        </div>
                        <div style={fieldStyle}>
                            <label style={labelStyle}>Bağlantı türü</label>
                            <select value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))} style={inputStyle}>
                                <option value="SqlServer">SQL Server</option>
                                <option value="RestApi">REST API</option>
                            </select>
                        </div>

                        {form.type === 'SqlServer' ? (
                            <>
                                <div style={fieldStyle}><label style={labelStyle}>Sunucu / adres</label><input required value={form.settings.server || ''} onChange={(event) => updateSetting('server', event.target.value)} style={inputStyle} placeholder="Sunucu adı veya sunucu\instance" /></div>
                                <div style={fieldStyle}><label style={labelStyle}>Veritabanı</label><input required value={form.settings.database || ''} onChange={(event) => updateSetting('database', event.target.value)} style={inputStyle} /></div>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontSize: '13px' }}><input type="checkbox" checked={!!form.settings.useIntegratedSecurity} onChange={(event) => updateSetting('useIntegratedSecurity', event.target.checked)} /> Windows kimlik doğrulaması kullan</label>
                                {!form.settings.useIntegratedSecurity && <>
                                    <div style={fieldStyle}><label style={labelStyle}>Kullanıcı adı</label><input required value={form.settings.username || ''} onChange={(event) => updateSetting('username', event.target.value)} style={inputStyle} /></div>
                                    <div style={fieldStyle}><label style={labelStyle}>Parola {form.id && form.hasSecret ? '(boş bırakılırsa mevcut parola korunur)' : ''}</label><input type="password" autoComplete="new-password" required={!form.id && !form.settings.useIntegratedSecurity} value={form.settings.password || ''} onChange={(event) => updateSetting('password', event.target.value)} style={inputStyle} /></div>
                                </>}
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', fontSize: '13px' }}><input type="checkbox" checked={!!form.settings.encrypt} onChange={(event) => updateSetting('encrypt', event.target.checked)} /> Bağlantıyı şifrele</label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontSize: '13px' }}><input type="checkbox" checked={!!form.settings.trustServerCertificate} onChange={(event) => updateSetting('trustServerCertificate', event.target.checked)} /> Sunucu sertifikasına güven (geliştirme ortamları için)</label>
                            </>
                        ) : (
                            <>
                                <div style={fieldStyle}><label style={labelStyle}>API adresi</label><input required type="url" value={form.settings.baseUrl || ''} onChange={(event) => updateSetting('baseUrl', event.target.value)} style={inputStyle} placeholder="https://api.ornek.com/" /></div>
                                <div style={fieldStyle}>
                                    <label style={labelStyle}>Kimlik doğrulama</label>
                                    <select value={form.settings.authType || 'None'} onChange={(event) => updateSetting('authType', event.target.value)} style={inputStyle}>
                                        <option value="None">Yok</option><option value="Bearer">Bearer token</option><option value="ApiKey">API anahtarı (header)</option>
                                    </select>
                                </div>
                                {form.settings.authType === 'ApiKey' && <div style={fieldStyle}><label style={labelStyle}>Header adı</label><input required value={form.settings.authHeaderName || ''} onChange={(event) => updateSetting('authHeaderName', event.target.value)} style={inputStyle} placeholder="X-API-Key" /></div>}
                                {form.settings.authType !== 'None' && <div style={fieldStyle}><label style={labelStyle}>{form.settings.authType === 'Bearer' ? 'Bearer token' : 'API anahtarı'} {form.id && form.hasSecret ? '(boş bırakılırsa mevcut değer korunur)' : ''}</label><input type="password" autoComplete="new-password" required={!form.id && !form.hasSecret} value={form.settings.credential || ''} onChange={(event) => updateSetting('credential', event.target.value)} style={inputStyle} /></div>}
                            </>
                        )}

                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '10px 0 18px', fontSize: '13px' }}><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} /> Bağlantı aktif</label>
                        {error && <div role="alert" style={{ padding: '9px', marginBottom: '12px', borderRadius: '6px', background: '#fee2e2', color: '#991b1b', fontSize: '13px' }}>{error}</div>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <ActionButton action="cancel" variant="secondary" onClick={() => setIsEditorOpen(false)}>İptal</ActionButton>
                            <button type="submit" disabled={saving || (form.id ? !hasPermission('integrations.update') : !hasPermission('integrations.create'))} style={primaryButtonStyle}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

export default ExternalConnectionsPage;
