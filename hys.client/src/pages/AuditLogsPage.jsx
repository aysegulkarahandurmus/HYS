import { useEffect, useState } from 'react';
import { apiFetch } from '../apiClient';

const AUDIT_LOGS_URL = 'https://localhost:7027/api/audit-logs?take=500';
const ACTION_LABELS = { Created: 'Eklendi', Updated: 'Değiştirildi', Deleted: 'Silindi' };

const parseJson = (value) => {
    if (!value) return null;
    try { return JSON.parse(value); } catch { return value; }
};

const formatValue = (value) => {
    if (value == null) return '—';
    if (typeof value === 'boolean') return value ? 'Aktif' : 'Pasif';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
};

export default function AuditLogsPage() {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        const loadLogs = async () => {
            try {
                const response = await apiFetch(AUDIT_LOGS_URL);
                const payload = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(payload?.message || 'İşlem geçmişi yüklenemedi.');
                if (!cancelled) setLogs(Array.isArray(payload) ? payload : []);
            } catch (loadError) {
                if (!cancelled) setError(loadError.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        loadLogs();
        return () => { cancelled = true; };
    }, []);

    return (
        <section style={{ padding: 24, color: '#0f172a' }}>
            <h2 style={{ margin: '0 0 6px' }}>İşlem Geçmişi</h2>
            <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: 13 }}>
                Son 500 değişiklik; işlemi yapan kişi, zaman, kayıt kimliği ve alanların önceki/yeni değerleri.
            </p>
            {error && <div role="alert" style={{ padding: 12, marginBottom: 12, borderRadius: 7, background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
            {loading ? <div style={{ padding: 16, color: '#64748b' }}>İşlem geçmişi yükleniyor…</div> : (
                <div style={{ overflowX: 'auto', background: '#fff', border: '1px solid #cbd5e1', borderRadius: 8 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead><tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
                            {['Tarih', 'Kullanıcı', 'İşlem', 'Kayıt', 'Değişen alanlar'].map((heading) => <th key={heading} style={{ padding: 10, borderBottom: '1px solid #cbd5e1', whiteSpace: 'nowrap' }}>{heading}</th>)}
                        </tr></thead>
                        <tbody>
                            {logs.length === 0 ? <tr><td colSpan={5} style={{ padding: 20, textAlign: 'center', color: '#64748b' }}>Henüz kayıtlı işlem geçmişi yok.</td></tr> : logs.map((log) => {
                                const oldValues = parseJson(log.oldValuesJson) || {};
                                const newValues = parseJson(log.newValuesJson) || {};
                                const fields = parseJson(log.changedFieldsJson) || [];
                                return <tr key={log.id} style={{ verticalAlign: 'top', borderBottom: '1px solid #e2e8f0' }}>
                                    <td style={{ padding: 10, whiteSpace: 'nowrap' }}>{new Date(log.changedAtUtc).toLocaleString('tr-TR')}</td>
                                    <td style={{ padding: 10, whiteSpace: 'nowrap' }}>{log.changedByUserName}</td>
                                    <td style={{ padding: 10, whiteSpace: 'nowrap' }}>{ACTION_LABELS[log.action] || log.action}</td>
                                    <td style={{ padding: 10, whiteSpace: 'nowrap' }}>{log.entityName} · {log.entityId}</td>
                                    <td style={{ padding: 10, minWidth: 320 }}>
                                        {fields.map((field) => <div key={field} style={{ marginBottom: 3 }}>
                                            <b>{field}:</b> {formatValue(oldValues[field])} <span style={{ color: '#64748b' }}>→</span> {formatValue(newValues[field])}
                                        </div>)}
                                    </td>
                                </tr>;
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
