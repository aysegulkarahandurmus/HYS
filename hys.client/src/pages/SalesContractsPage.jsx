import { apiFetch } from '../apiClient';
import { useCallback, useEffect, useMemo, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import ExcelExportButton from '../components/ExcelExportButton';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import GroupedTableRows from '../components/GroupedTableRows';
import useTablePreferences from '../hooks/useTablePreferences';
import { hasPermission } from '../auth/permissionAccess';
import useTableGrouping from '../hooks/useTableGrouping';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';

const API_URL = 'https://localhost:7027/api/sales-contracts';
const KEYS = ['id', 'number', 'name', 'customerName', 'startDate', 'endDate', 'currencyCode', 'unitPriceCount', 'isActive'];
const localDate = () => new Date().toISOString().slice(0, 10);
const formatDate = (value) => value ? new Date(value).toLocaleDateString('tr-TR') : '-';
const COLUMNS = [
    { key: 'id', label: 'ID', value: 'id' },
    { key: 'number', label: 'Sözleşme No', value: 'number' },
    { key: 'name', label: 'Sözleşme Adı', value: 'name' },
    { key: 'customerName', label: 'Müşteri', value: 'customerName' },
    { key: 'startDate', label: 'Başlangıç', value: (row) => formatDate(row.startDate) },
    { key: 'endDate', label: 'Bitiş', value: (row) => formatDate(row.endDate) },
    { key: 'currencyCode', label: 'Para Birimi', value: 'currencyCode' },
    { key: 'unitPriceCount', label: 'Birim Fiyat', value: (row) => row.unitPrices?.length ?? 0 },
    { key: 'isActive', label: 'Durum', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
];
const WIDTHS = { id: 60, number: 140, name: 200, customerName: 190, startDate: 115, endDate: 115, currencyCode: 95, unitPriceCount: 110, isActive: 85 };
const INPUT = { width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b' };
const BUTTON = { padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer' };
const EMPTY_PRICE = () => ({ code: '', description: '', unit: 'Adet', unitPrice: '' });
const EMPTY_FORM = () => ({ number: '', name: '', customerName: '', startDate: localDate(), endDate: '', currencyCode: 'TRY', isActive: true, unitPrices: [EMPTY_PRICE()] });

async function getError(response, fallback) {
    const text = await response.text();
    try {
        const data = JSON.parse(text);
        return data.title || data.detail || Object.values(data.errors || {}).flat().join(' ') || fallback;
    } catch { return text || fallback; }
}

function SalesContractsPage() {
    const [contracts, setContracts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [filters, setFilters] = useState(Object.fromEntries(KEYS.map((key) => [key, ''])));
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [columnWidths, setColumnWidths] = useTablePreferences('sales-contracts', WIDTHS);
    const [hiddenColumns, setHiddenColumns] = useState(() => { try { return JSON.parse(localStorage.getItem('hys-hidden-columns-sales-contracts')) || []; } catch { return []; } });
    const [columnOrder, setColumnOrder] = useState(() => {
        try { const saved = JSON.parse(localStorage.getItem('hys-column-order-sales-contracts')); return Array.isArray(saved) ? [...saved.filter((key) => KEYS.includes(key)), ...KEYS.filter((key) => !saved.includes(key))] : KEYS; }
        catch { return KEYS; }
    });
    const [draggedColumn, setDraggedColumn] = useState(null);
    const { groupKeys, setGroupKeys } = useTableGrouping('sales-contracts', KEYS);

    const fetchContracts = useCallback(async () => {
        try {
            setError('');
            const response = await apiFetch(API_URL);
            if (!response.ok) throw new Error('Sözleşmeler alınamadı.');
            setContracts(await response.json());
        } catch (fetchError) { setError(fetchError.message); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => {
        const timeoutId = window.setTimeout(fetchContracts, 0);
        return () => window.clearTimeout(timeoutId);
    }, [fetchContracts]);
    useEffect(() => { localStorage.setItem('hys-hidden-columns-sales-contracts', JSON.stringify(hiddenColumns)); }, [hiddenColumns]);
    useEffect(() => { localStorage.setItem('hys-column-order-sales-contracts', JSON.stringify(columnOrder)); }, [columnOrder]);

    const visibleColumns = useMemo(() => columnOrder.filter((key) => !hiddenColumns.includes(key)), [columnOrder, hiddenColumns]);
    const orderedColumns = useMemo(() => visibleColumns.map((key) => COLUMNS.find((column) => column.key === key)).filter(Boolean), [visibleColumns]);
    const selectedContract = contracts.find((contract) => contract.id === selectedId) || null;
    const hasActiveFilter = Object.values(filters).some((value) => String(value).trim() !== '');
    const filteredRows = useMemo(() => contracts.filter((contract) => KEYS.every((key) => {
        const filter = String(filters[key] || '').trim().toLocaleLowerCase('tr-TR');
        if (!filter) return true;
        const column = COLUMNS.find((item) => item.key === key);
        const value = typeof column.value === 'function' ? column.value({ ...contract, unitPriceCount: contract.unitPrices?.length || 0 }) : key === 'unitPriceCount' ? contract.unitPrices?.length : contract[column.value];
        return String(value ?? '').toLocaleLowerCase('tr-TR').includes(filter);
    })), [contracts, filters]);
    const sortedRows = useMemo(() => sortRows(filteredRows, sortConfig, (row, key) => {
        if (key === 'unitPriceCount') return row.unitPrices?.length || 0;
        if (key === 'startDate' || key === 'endDate') return row[key] ? new Date(row[key]).getTime() : null;
        return row[key];
    }), [filteredRows, sortConfig]);
    const pagination = paginateRows(sortedRows, page, pageSize);

    const resizeColumn = (event, key) => {
        event.preventDefault(); event.stopPropagation(); const startX = event.clientX; const startWidth = columnWidths[key] ?? 120;
        const move = (moveEvent) => setColumnWidths((previous) => ({ ...previous, [key]: Math.max(60, startWidth + moveEvent.clientX - startX) }));
        const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
        window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    };
    const moveColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey || sourceKey === targetKey) return;
        setColumnOrder((current) => { const next = current.filter((key) => key !== sourceKey); const target = next.indexOf(targetKey); next.splice(target < 0 ? next.length : target + (insertBefore ? 0 : 1), 0, sourceKey); return next; });
        setDraggedColumn(null);
    };
    const clearFilters = () => { setFilters(Object.fromEntries(KEYS.map((key) => [key, '']))); setPage(1); };
    const openNew = () => { if (!hasPermission('contracts.create')) return; setEditingId(null); setForm(EMPTY_FORM()); setError(''); setMessage(''); setModalOpen(true); };
    const openEdit = (contract) => {
        if (!hasPermission('contracts.update')) return;
        setEditingId(contract.id);
        setForm({ ...contract, startDate: contract.startDate?.slice(0, 10), endDate: contract.endDate?.slice(0, 10) || '', unitPrices: contract.unitPrices?.map((price) => ({ ...price, unitPrice: price.unitPrice })) || [] });
        setError(''); setMessage(''); setModalOpen(true);
    };
    const updatePrice = (index, key, value) => setForm((current) => ({ ...current, unitPrices: current.unitPrices.map((price, rowIndex) => rowIndex === index ? { ...price, [key]: value } : price) }));
    const saveContract = async (event) => {
        event.preventDefault(); setSaving(true); setError(''); setMessage('');
        try {
            const payload = { ...form, endDate: form.endDate || null, unitPrices: form.unitPrices.map((price) => ({ ...price, unitPrice: Number(price.unitPrice) })) };
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, { method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (!response.ok) throw new Error(await getError(response, 'Sözleşme kaydedilemedi.'));
            setModalOpen(false); setMessage(editingId ? 'Sözleşme güncellendi.' : 'Sözleşme oluşturuldu.'); await fetchContracts();
        } catch (saveError) { setError(saveError.message); }
        finally { setSaving(false); }
    };

    return (
        <div style={{ padding: '24px 32px', background: '#fff', minHeight: 'calc(100vh - 58px)', color: '#1e293b' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', flexWrap: 'wrap', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '18px' }}>Sözleşme &amp; Birim Fiyatlar
                    <ExcelExportButton permissionModule="contracts" rows={sortedRows} columnWidths={columnWidths} fileName="Satis_Sozlesmeleri" sheetName="Sözleşmeler" columns={orderedColumns.map((column) => ({ key: column.key, header: column.label, value: column.value }))} />
                    <ColumnVisibilityMenu columns={COLUMNS} hiddenColumns={hiddenColumns} setHiddenColumns={setHiddenColumns} draggedColumn={draggedColumn} setDraggedColumn={setDraggedColumn} />
                </h2>
                <div style={{ fontSize: '13px', color: '#64748b' }}>Filtrelenen: <strong>{filteredRows.length}</strong> / Toplam: <strong>{contracts.length}</strong>{hasActiveFilter && <button type="button" onClick={clearFilters} style={{ ...BUTTON, marginLeft: '10px', padding: '4px 10px', fontSize: '12px' }}>Filtreleri Temizle</button>}</div>
            </div>
            {error && <div role="alert" style={{ marginBottom: '12px', padding: '12px', borderRadius: '7px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
            {message && <div role="status" style={{ marginBottom: '12px', padding: '12px', borderRadius: '7px', background: '#dcfce7', color: '#166534' }}>{message}</div>}
            <ColumnGroupingBar columns={COLUMNS} groupKeys={groupKeys} setGroupKeys={setGroupKeys} permissionModule="contracts" />
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                {loading ? <div style={{ padding: '24px' }}>Sözleşmeler yükleniyor…</div> : <table style={{ width: `${orderedColumns.reduce((sum, column) => sum + (columnWidths[column.key] ?? WIDTHS[column.key]), 0)}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                    <colgroup>{orderedColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? WIDTHS[column.key]}px` }} />)}</colgroup>
                    <thead>
                        <tr style={{ background: '#f1f5f9' }}>{orderedColumns.map((column) => <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig} onSort={(key, event) => { setSortConfig((current) => toggleSort(current, key, event.shiftKey)); setPage(1); }} onResizeStart={(event) => resizeColumn(event, column.key)} onColumnDragStart={setDraggedColumn} onColumnDrop={moveColumn} style={{ width: `${columnWidths[column.key] ?? WIDTHS[column.key]}px` }} />)}</tr>
                        <tr style={{ background: '#f8fafc' }}>{orderedColumns.map((column) => <th key={column.key} style={{ padding: '5px' }}>{column.key === 'isActive' ? <select value={filters.isActive} onChange={(event) => { setFilters((current) => ({ ...current, isActive: event.target.value })); setPage(1); }} style={INPUT}><option value="">Tümü</option><option value="aktif">Aktif</option><option value="pasif">Pasif</option></select> : <input value={filters[column.key]} onChange={(event) => { setFilters((current) => ({ ...current, [column.key]: event.target.value })); setPage(1); }} placeholder="İçerir…" style={INPUT} />}</th>)}</tr>
                    </thead>
                    <tbody>{pagination.pagedRows.length === 0 ? <tr><td colSpan={orderedColumns.length || 1} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>{contracts.length ? 'Filtreye uygun sözleşme bulunamadı.' : 'Henüz sözleşme tanımı yok.'}</td></tr> : <GroupedTableRows rows={pagination.pagedRows} groupKeys={groupKeys.filter((key) => !hiddenColumns.includes(key))} columns={COLUMNS} getGroupValue={(row, key) => key === 'unitPriceCount' ? row.unitPrices?.length || 0 : row[key]} colSpan={orderedColumns.length} renderRow={(contract) => <tr key={contract.id} onClick={() => setSelectedId(contract.id)} onDoubleClick={() => openEdit(contract)} style={{ borderBottom: '1px solid #e2e8f0', background: contract.id === selectedId ? '#dbeafe' : '#fff', cursor: 'pointer' }} title="Seçmek için tıkla, düzenlemek için çift tıkla">{orderedColumns.map((column) => <td key={column.key} style={{ padding: '9px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{column.key === 'isActive' ? <span style={{ color: contract.isActive ? '#15803d' : '#b91c1c' }}>{contract.isActive ? 'Aktif' : 'Pasif'}</span> : typeof column.value === 'function' ? column.value(contract) : column.key === 'unitPriceCount' ? contract.unitPrices?.length || 0 : contract[column.value] ?? '-'}</td>)}</tr>} />}</tbody>
                </table>}
            </div>
            <div style={{ marginTop: '10px' }}><PaginationBar page={pagination.safePage} totalPages={pagination.totalPages} totalCount={pagination.totalCount} pageSize={pagination.safeSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} /></div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', alignItems: 'center', flexWrap: 'wrap' }}><button type="button" disabled={!hasPermission('contracts.create')} onClick={openNew} style={{ padding: '10px 20px', background: '#2563eb', color: '#fff', border: 0, borderRadius: '6px', fontWeight: 600, cursor: 'pointer' }}>＋ Sözleşme Ekle</button><button type="button" disabled={!selectedContract || !hasPermission('contracts.update')} onClick={() => selectedContract && openEdit(selectedContract)} style={{ padding: '10px 20px', background: selectedContract ? '#0f766e' : '#cbd5e1', color: selectedContract ? '#fff' : '#64748b', border: 0, borderRadius: '6px', fontWeight: 600, cursor: selectedContract ? 'pointer' : 'not-allowed' }}>✎ Düzenle</button><span style={{ marginLeft: 'auto', color: '#64748b', fontSize: '12px' }}>Birim fiyat değişiklikleri yeni hakedişlere uygulanır; oluşturulmuş hakediş satırları fiyatı kendi üzerinde saklar.</span></div>

            {modalOpen && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', padding: '18px', background: '#0f172a80' }}>
                <form onSubmit={saveContract} style={{ width: 'min(900px, 96vw)', maxHeight: '94vh', overflowY: 'auto', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                    <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{editingId ? 'Sözleşmeyi Düzenle' : 'Yeni Sözleşme'}</h2>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
                        {[['number', 'Sözleşme No'], ['name', 'Sözleşme Adı'], ['customerName', 'Müşteri'], ['currencyCode', 'Para Birimi']].map(([key, label]) => <label key={key} style={{ fontSize: '13px', fontWeight: 600 }}>{label}<input required maxLength={key === 'number' ? 40 : key === 'currencyCode' ? 3 : 150} value={form[key] || ''} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} style={{ ...INPUT, marginTop: '5px', textTransform: key === 'currencyCode' ? 'uppercase' : undefined }} /></label>)}
                        <label style={{ fontSize: '13px', fontWeight: 600 }}>Başlangıç Tarihi<input required type="date" value={form.startDate || ''} onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))} style={{ ...INPUT, marginTop: '5px' }} /></label>
                        <label style={{ fontSize: '13px', fontWeight: 600 }}>Bitiş Tarihi<input type="date" value={form.endDate || ''} onChange={(event) => setForm((current) => ({ ...current, endDate: event.target.value }))} style={{ ...INPUT, marginTop: '5px' }} /></label>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', marginBottom: '8px' }}><h3 style={{ margin: 0, fontSize: '15px' }}>Birim Fiyat Listesi</h3><button type="button" onClick={() => setForm((current) => ({ ...current, unitPrices: [...current.unitPrices, EMPTY_PRICE()] }))} style={BUTTON}>＋ Satır Ekle</button></div>
                    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: '650px', borderCollapse: 'collapse' }}><thead><tr style={{ background: '#f1f5f9' }}>{['Kod', 'Açıklama', 'Birim', `Birim Fiyat (${form.currencyCode || 'TRY'})`, ''].map((label) => <th key={label} style={{ padding: '7px', textAlign: 'left', fontSize: '12px' }}>{label}</th>)}</tr></thead><tbody>{form.unitPrices.map((price, index) => <tr key={`${index}-${price.id || 'new'}`}><td style={{ padding: '4px' }}><input required maxLength={40} value={price.code} onChange={(event) => updatePrice(index, 'code', event.target.value)} style={INPUT} /></td><td style={{ padding: '4px' }}><input required maxLength={200} value={price.description} onChange={(event) => updatePrice(index, 'description', event.target.value)} style={INPUT} /></td><td style={{ padding: '4px' }}><input required maxLength={30} value={price.unit} onChange={(event) => updatePrice(index, 'unit', event.target.value)} style={INPUT} /></td><td style={{ padding: '4px' }}><input required type="number" min="0" step="0.01" value={price.unitPrice} onChange={(event) => updatePrice(index, 'unitPrice', event.target.value)} style={INPUT} /></td><td style={{ padding: '4px' }}><button type="button" disabled={form.unitPrices.length <= 1} onClick={() => setForm((current) => ({ ...current, unitPrices: current.unitPrices.filter((_, rowIndex) => rowIndex !== index) }))} style={{ ...BUTTON, color: '#b91c1c' }}>Sil</button></td></tr>)}</tbody></table></div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '14px 0' }}><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} /> Sözleşme aktif</label>
                    {error && <div role="alert" style={{ color: '#b91c1c', marginBottom: '12px', fontSize: '13px' }}>{error}</div>}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}><button type="button" onClick={() => setModalOpen(false)} style={BUTTON}>İptal</button><button type="submit" disabled={saving} style={{ ...BUTTON, border: 0, background: '#2563eb', color: '#fff' }}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button></div>
                </form>
            </div>}
        </div>
    );
}

export default SalesContractsPage;
