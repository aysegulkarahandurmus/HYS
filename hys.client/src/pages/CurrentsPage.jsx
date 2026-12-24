import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../apiClient';
import ExcelExportButton from '../components/ExcelExportButton';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { hasPermission } from '../auth/permissionAccess';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';

const API_URL = 'https://localhost:7027/api/currents';
const DEFINITIONS_URL = 'https://localhost:7027/api/current-definitions';
const fields = [
    { key: 'code', label: 'Cari Kodu', value: (row) => row.code },
    { key: 'name', label: 'Cari Adı', value: (row) => row.name },
    { key: 'typeName', label: 'Cari Tipi', value: (row) => row.type?.name || '-' },
    { key: 'categoryName', label: 'Kategori', value: (row) => row.category?.name || '-' },
    { key: 'phone1', label: 'Telefon', value: (row) => row.phone1 || '-' },
    { key: 'email', label: 'E-posta', value: (row) => row.email || '-' },
    { key: 'responsibleName', label: 'Sorumlu', value: (row) => row.responsibleName || '-' },
    { key: 'section', label: 'Kısım', value: (row) => row.section || '-' },
    { key: 'isActive', label: 'Durum', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
];
const emptyForm = {
    code: '', name: '', typeId: '', categoryId: '', paymentMethodId: '', paymentTermId: '',
    taxNumber: '', taxOffice: '', phone1: '', phone2: '', faxNumber: '', email: '',
    address: '', country: '', city: '', district: '', responsibleName: '', section: '', isActive: true,
};
const inputStyle = {
    display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '5px', padding: '8px',
    border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b', font: 'inherit',
};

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

function CurrentsPage({ shortcutMap = { NEW_RECORD: 'Ctrl+A', EDIT_RECORD: 'Ctrl+D' } }) {
    const [currents, setCurrents] = useState([]);
    const [definitions, setDefinitions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [modalOpen, setModalOpen] = useState(false);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [sortConfig, setSortConfig] = useState({ key: 'code', direction: 'asc' });

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [currentsResponse, definitionsResponse] = await Promise.all([
                apiFetch(API_URL),
                apiFetch(DEFINITIONS_URL),
            ]);
            if (!currentsResponse.ok) throw new Error(await errorMessage(currentsResponse, 'Cari listesi yüklenemedi.'));
            if (!definitionsResponse.ok) throw new Error(await errorMessage(definitionsResponse, 'Cari tanımları yüklenemedi.'));
            const [currentData, definitionData] = await Promise.all([currentsResponse.json(), definitionsResponse.json()]);
            setCurrents(currentData);
            setDefinitions(definitionData);
        } catch (loadError) {
            setError(loadError.message || 'Cari kayıtları yüklenemedi.');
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
        return currents.filter((current) => !needle || [
            current.code, current.name, current.type?.name, current.category?.name,
            current.phone1, current.email, current.responsibleName, current.section,
        ].some((value) => String(value || '').toLocaleLowerCase('tr-TR').includes(needle)));
    }, [currents, filter]);
    const sortedRows = useMemo(() => sortRows(filteredRows, sortConfig, (row, key) => {
        const field = fields.find((item) => item.key === key);
        return field ? field.value(row) : row[key];
    }), [filteredRows, sortConfig]);
    const pagination = paginateRows(sortedRows, page, pageSize);
    const selected = currents.find((current) => current.id === selectedId);

    const openNew = () => {
        if (!hasPermission('currents.create')) return;
        setError('');
        setEditingId(null);
        setForm({ ...emptyForm });
        setModalOpen(true);
    };

    const openEdit = (current) => {
        if (!current || !hasPermission('currents.update')) return;
        setError('');
        setEditingId(current.id);
        setForm({
            ...emptyForm,
            ...current,
            typeId: current.typeId ? String(current.typeId) : '',
            categoryId: current.categoryId ? String(current.categoryId) : '',
            paymentMethodId: current.paymentMethodId ? String(current.paymentMethodId) : '',
            paymentTermId: current.paymentTermId ? String(current.paymentTermId) : '',
        });
        setModalOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        if (editingId ? !hasPermission('currents.update') : !hasPermission('currents.create')) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }
        setError('');
        const payload = {
            ...form,
            typeId: form.typeId ? Number(form.typeId) : null,
            categoryId: form.categoryId ? Number(form.categoryId) : null,
            paymentMethodId: form.paymentMethodId ? Number(form.paymentMethodId) : null,
            paymentTermId: form.paymentTermId ? Number(form.paymentTermId) : null,
        };
        try {
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!response.ok) throw new Error(await errorMessage(response, 'Cari kaydedilemedi.'));
            const saved = await response.json();
            setCurrents((items) => editingId
                ? items.map((item) => item.id === saved.id ? saved : item)
                : [...items, saved]);
            setSelectedId(saved.id);
            setModalOpen(false);
        } catch (saveError) {
            setError(saveError.message || 'Cari kaydedilemedi.');
        }
    };

    const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const optionsFor = (kind) => definitions.filter((definition) => definition.kind === kind && definition.isActive);
    const setSelect = (key, label, kind) => (
        <label key={key} style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
            {label}
            <select value={form[key]} onChange={(event) => updateForm(key, event.target.value)} style={inputStyle}>
                <option value="">Seçilmedi</option>
                {optionsFor(kind).map((definition) => <option key={definition.id} value={definition.id}>{definition.code} - {definition.name}</option>)}
            </select>
        </label>
    );
    const setInput = (key, label, maxLength, type = 'text') => (
        <label key={key} style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
            {label}
            <input type={type} maxLength={maxLength} value={form[key] || ''} onChange={(event) => updateForm(key, event.target.value)} style={inputStyle} />
        </label>
    );

    return (
        <div style={{ padding: '24px 32px', minHeight: 'calc(100vh - 58px)', background: '#fff', color: '#1e293b', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px' }}>Cari Kartları</h2>
                <ExcelExportButton
                    permissionModule="currents"
                    rows={sortedRows}
                    fileName="Cari_Listesi"
                    sheetName="Cari Kartları"
                    columns={fields.map((field) => ({ key: field.key, header: field.label, value: field.value }))}
                />
            </div>
            {error && <div role="alert" style={{ padding: '12px', marginBottom: '12px', background: '#fee2e2', color: '#991b1b', borderRadius: '6px' }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
                <input type="search" aria-label="Cari ara" placeholder="Kod, ad, cari tipi, telefon veya e-posta ara..." value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }} style={{ width: 'min(460px, 100%)', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <span style={{ fontSize: '13px', color: '#64748b' }}>Filtrelenen: <strong>{pagination.totalCount}</strong> / Toplam: <strong>{currents.length}</strong></span>
            </div>
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: '850px', borderCollapse: 'collapse', fontSize: '14px' }}>
                    <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                            {fields.map((field) => <SortableTh key={field.key} label={field.label} sortKey={field.key} sortConfig={sortConfig} onSort={(key, event) => setSortConfig((current) => toggleSort(current, key, event.shiftKey))} />)}
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? <tr><td colSpan={fields.length} style={{ padding: '24px', color: '#64748b' }}>Cari kayıtları yükleniyor...</td></tr>
                            : pagination.pagedRows.length === 0 ? <tr><td colSpan={fields.length} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>{currents.length ? 'Arama kriterine uygun cari bulunamadı.' : 'Henüz cari kaydı yok.'}</td></tr>
                                : pagination.pagedRows.map((current) => (
                                    <tr key={current.id} onClick={() => setSelectedId(current.id)} onDoubleClick={() => openEdit(current)} style={{ borderBottom: '1px solid #e2e8f0', background: selectedId === current.id ? '#dbeafe' : '#fff', cursor: 'pointer' }}>
                                        {fields.map((field) => <td key={field.key} style={{ padding: '10px' }}>{field.key === 'isActive'
                                            ? <span style={{ padding: '2px 8px', borderRadius: '999px', background: current.isActive ? '#dcfce7' : '#fee2e2', color: current.isActive ? '#166534' : '#991b1b', fontSize: '12px' }}>{field.value(current)}</span>
                                            : field.value(current)}</td>)}
                                    </tr>
                                ))}
                    </tbody>
                </table>
            </div>
            <PaginationBar page={pagination.safePage} totalPages={pagination.totalPages} totalCount={pagination.totalCount} pageSize={pagination.safeSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', flexWrap: 'wrap' }}>
                <button type="button" onClick={openNew} disabled={!hasPermission('currents.create')} style={{ padding: '10px 20px', background: '#2563eb', color: '#fff', border: 0, borderRadius: '6px', fontWeight: 600, cursor: 'pointer' }}>+ Yeni Cari ({shortcutMap.NEW_RECORD})</button>
                <button type="button" onClick={() => openEdit(selected)} disabled={!selected || !hasPermission('currents.update')} style={{ padding: '10px 20px', background: selected ? '#0f766e' : '#cbd5e1', color: selected ? '#fff' : '#64748b', border: 0, borderRadius: '6px', fontWeight: 600, cursor: selected ? 'pointer' : 'not-allowed' }}>Düzenle ({shortcutMap.EDIT_RECORD})</button>
            </div>

            {modalOpen && (
                <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', padding: '16px', background: '#0f172a80' }}>
                    <form onSubmit={save} style={{ width: 'min(900px, 96vw)', maxHeight: '94vh', overflowY: 'auto', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{editingId ? 'Cari Kartını Düzenle' : 'Yeni Cari Kartı'}</h2>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                            {setInput('code', 'Cari Kodu *', 40)}
                            {setInput('name', 'Cari Adı *', 150)}
                            {setSelect('typeId', 'Cari Tipi', 'type')}
                            {setSelect('categoryId', 'Kategori', 'category')}
                            {setSelect('paymentMethodId', 'Ödeme Şekli', 'payment-method')}
                            {setSelect('paymentTermId', 'Ödeme Vadesi', 'payment-term')}
                            {setInput('taxNumber', 'Vergi / T.C. No', 30)}
                            {setInput('taxOffice', 'Vergi Dairesi', 100)}
                            {setInput('phone1', 'Telefon 1', 40, 'tel')}
                            {setInput('phone2', 'Telefon 2', 40, 'tel')}
                            {setInput('faxNumber', 'Faks', 40, 'tel')}
                            {setInput('email', 'E-posta', 254, 'email')}
                            {setInput('responsibleName', 'Sorumlu', 150)}
                            {setInput('section', 'Kısım', 100)}
                            {setInput('country', 'Ülke', 100)}
                            {setInput('city', 'Şehir', 100)}
                            {setInput('district', 'İlçe', 100)}
                            <label style={{ gridColumn: '1 / -1', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                                Adres
                                <textarea maxLength={500} rows={3} value={form.address || ''} onChange={(event) => updateForm('address', event.target.value)} style={{ ...inputStyle, resize: 'vertical' }} />
                            </label>
                        </div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '14px 0' }}><input type="checkbox" checked={!!form.isActive} onChange={(event) => updateForm('isActive', event.target.checked)} /> Kullanımda</label>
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

export default CurrentsPage;
