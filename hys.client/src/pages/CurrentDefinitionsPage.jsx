import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../apiClient';
import ExcelExportButton from '../components/ExcelExportButton';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { hasPermission } from '../auth/permissionAccess';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';

const API_URL = 'https://localhost:7027/api/current-definitions';
const kinds = [
    { key: 'type', label: 'Cari Tipleri' },
    { key: 'category', label: 'Cari Kategorileri' },
    { key: 'payment-method', label: 'Ödeme Şekilleri' },
    { key: 'payment-term', label: 'Ödeme Vadeleri' },
];
const columns = [
    { key: 'id', label: 'ID', value: (row) => row.id },
    { key: 'code', label: 'Kod', value: (row) => row.code },
    { key: 'name', label: 'Tanım', value: (row) => row.name },
    { key: 'isActive', label: 'Durum', value: (row) => row.isActive ? 'Kullanımda' : 'Kullanım dışı' },
];
const inputStyle = { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '5px', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b', font: 'inherit' };

async function errorMessage(response, fallback) {
    const body = await response.text();
    if (!body) return fallback;
    try {
        const parsed = JSON.parse(body);
        return typeof parsed === 'string' ? parsed : parsed.message || body;
    } catch {
        return body;
    }
}

function CurrentDefinitionsPage() {
    const [definitions, setDefinitions] = useState([]);
    const [activeKind, setActiveKind] = useState('type');
    const [filter, setFilter] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState({ code: '', name: '', isActive: true });
    const [modalOpen, setModalOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [sortConfig, setSortConfig] = useState({ key: 'code', direction: 'asc' });

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const response = await apiFetch(API_URL);
            if (!response.ok) throw new Error(await errorMessage(response, 'Cari tanımları yüklenemedi.'));
            setDefinitions(await response.json());
        } catch (loadError) {
            setError(loadError.message || 'Cari tanımları yüklenemedi.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(load, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    const filteredRows = useMemo(() => {
        const needle = filter.trim().toLocaleLowerCase('tr-TR');
        return definitions.filter((definition) => definition.kind === activeKind && (!needle || [
            definition.code, definition.name, definition.isActive ? 'kullanımda' : 'kullanım dışı',
        ].some((value) => String(value).toLocaleLowerCase('tr-TR').includes(needle))));
    }, [activeKind, definitions, filter]);
    const sortedRows = useMemo(() => sortRows(filteredRows, sortConfig, (row, key) => {
        const column = columns.find((item) => item.key === key);
        return column ? column.value(row) : row[key];
    }), [filteredRows, sortConfig]);
    const pagination = paginateRows(sortedRows, page, pageSize);
    const selected = filteredRows.find((definition) => definition.id === selectedId);
    const activeKindLabel = kinds.find((kind) => kind.key === activeKind)?.label || 'Cari Tanımları';

    const chooseKind = (kind) => {
        setActiveKind(kind);
        setPage(1);
        setSelectedId(null);
        setModalOpen(false);
        setError('');
    };

    const openNew = () => {
        if (!hasPermission('currents.create')) return;
        setEditingId(null);
        setForm({ code: '', name: '', isActive: true });
        setError('');
        setModalOpen(true);
    };

    const openEdit = (definition) => {
        if (!definition || !hasPermission('currents.update')) return;
        setEditingId(definition.id);
        setForm({ code: definition.code, name: definition.name, isActive: definition.isActive });
        setError('');
        setModalOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        if (editingId ? !hasPermission('currents.update') : !hasPermission('currents.create')) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }
        setError('');
        try {
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...form, kind: activeKind }),
            });
            if (!response.ok) throw new Error(await errorMessage(response, 'Cari tanımı kaydedilemedi.'));
            const saved = await response.json();
            setDefinitions((current) => editingId
                ? current.map((item) => item.id === saved.id ? saved : item)
                : [...current, saved]);
            setSelectedId(saved.id);
            setModalOpen(false);
        } catch (saveError) {
            setError(saveError.message || 'Cari tanımı kaydedilemedi.');
        }
    };

    return (
        <div style={{ padding: '24px 32px', minHeight: 'calc(100vh - 58px)', background: '#fff', color: '#1e293b', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px' }}>Cari Tanımları - {activeKindLabel}</h2>
                <ExcelExportButton
                    permissionModule="currents"
                    rows={sortedRows}
                    fileName="Cari_Tanimlari"
                    sheetName={activeKindLabel}
                    columns={columns.map((column) => ({ key: column.key, header: column.label, value: column.value }))}
                />
            </div>
            <div role="tablist" aria-label="Cari tanım türleri" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                {kinds.map((kind) => (
                    <button key={kind.key} type="button" role="tab" aria-selected={activeKind === kind.key} onClick={() => chooseKind(kind.key)} style={{ padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', background: activeKind === kind.key ? '#dbeafe' : '#fff', color: activeKind === kind.key ? '#1e40af' : '#334155', fontWeight: 600, cursor: 'pointer' }}>
                        {kind.label}
                    </button>
                ))}
            </div>
            {error && <div role="alert" style={{ padding: '12px', marginBottom: '12px', background: '#fee2e2', color: '#991b1b', borderRadius: '6px' }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
                <input type="search" aria-label={`${activeKindLabel} içinde ara`} placeholder="Kod veya tanım ara..." value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }} style={{ width: 'min(420px, 100%)', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <span style={{ fontSize: '13px', color: '#64748b' }}>Kayıt: <strong>{pagination.totalCount}</strong></span>
            </div>
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: '600px', borderCollapse: 'collapse', fontSize: '14px' }}>
                    <thead><tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                        {columns.map((column) => <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig} onSort={(key, event) => setSortConfig((current) => toggleSort(current, key, event.shiftKey))} />)}
                    </tr></thead>
                    <tbody>
                        {loading ? <tr><td colSpan={columns.length} style={{ padding: '24px', color: '#64748b' }}>Tanımlar yükleniyor...</td></tr>
                            : pagination.pagedRows.length === 0 ? <tr><td colSpan={columns.length} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>Bu tanım türünde kayıt yok.</td></tr>
                                : pagination.pagedRows.map((definition) => (
                                    <tr key={definition.id} onClick={() => setSelectedId(definition.id)} onDoubleClick={() => openEdit(definition)} style={{ borderBottom: '1px solid #e2e8f0', background: selectedId === definition.id ? '#dbeafe' : '#fff', cursor: 'pointer' }}>
                                        {columns.map((column) => <td key={column.key} style={{ padding: '10px' }}>{column.key === 'isActive'
                                            ? <span style={{ padding: '2px 8px', borderRadius: '999px', background: definition.isActive ? '#dcfce7' : '#fee2e2', color: definition.isActive ? '#166534' : '#991b1b', fontSize: '12px' }}>{column.value(definition)}</span>
                                            : column.value(definition)}</td>)}
                                    </tr>
                                ))}
                    </tbody>
                </table>
            </div>
            <PaginationBar page={pagination.safePage} totalPages={pagination.totalPages} totalCount={pagination.totalCount} pageSize={pagination.safeSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button type="button" onClick={openNew} disabled={!hasPermission('currents.create')} style={{ padding: '10px 20px', background: '#2563eb', color: '#fff', border: 0, borderRadius: '6px', fontWeight: 600, cursor: 'pointer' }}>+ Yeni Tanım</button>
                <button type="button" onClick={() => openEdit(selected)} disabled={!selected || !hasPermission('currents.update')} style={{ padding: '10px 20px', background: selected ? '#0f766e' : '#cbd5e1', color: selected ? '#fff' : '#64748b', border: 0, borderRadius: '6px', fontWeight: 600, cursor: selected ? 'pointer' : 'not-allowed' }}>Düzenle</button>
            </div>
            {modalOpen && (
                <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', padding: '16px', background: '#0f172a80' }}>
                    <form onSubmit={save} style={{ width: 'min(480px, 96vw)', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '18px' }}>{editingId ? 'Cari Tanımını Düzenle' : `Yeni ${activeKindLabel}`}</h2>
                        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Kod *
                            <input required maxLength={40} value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} style={inputStyle} />
                        </label>
                        <label style={{ display: 'block', marginTop: '12px', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Tanım *
                            <input required maxLength={150} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} style={inputStyle} />
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '14px 0' }}><input type="checkbox" checked={!!form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} /> Kullanımda</label>
                        {error && <div role="alert" style={{ marginBottom: '12px', color: '#b91c1c' }}>{error}</div>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <button type="button" onClick={() => setModalOpen(false)} style={{ padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#334155' }}>İptal</button>
                            <button type="submit" style={{ padding: '8px 16px', border: 0, borderRadius: '6px', background: '#2563eb', color: '#fff', fontWeight: 600 }}>Kaydet</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

export default CurrentDefinitionsPage;
