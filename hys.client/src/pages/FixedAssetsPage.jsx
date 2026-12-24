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

const API_URL = 'https://localhost:7027/api/fixedassets';
const CURRENTS_URL = 'https://localhost:7027/api/currents/lookups';
const KEYS = ['id', 'code', 'name', 'category', 'brand', 'model', 'serialNumber', 'plateNumber', 'ownerName', 'chassisNumber', 'engineNumber', 'color', 'responsibleName', 'responsiblePhone', 'requiresMaintenance', 'custodyStatus', 'currentRecipientName', 'currentDepartment', 'purchaseDate', 'purchaseCost', 'isActive'];
const COLUMNS = [
    { key: 'id', label: 'ID', value: 'id' },
    { key: 'code', label: 'Varlık Kodu', value: 'code' },
    { key: 'name', label: 'Varlık Adı', value: 'name' },
    { key: 'category', label: 'Kategori', value: 'category' },
    { key: 'brand', label: 'Marka', value: (row) => row.brand || '-' },
    { key: 'model', label: 'Model', value: (row) => row.model || '-' },
    { key: 'serialNumber', label: 'Seri No', value: (row) => row.serialNumber || '-' },
    { key: 'plateNumber', label: 'Kapı / Plaka No', value: (row) => row.plateNumber || '-' },
    { key: 'ownerName', label: 'Araç Sahibi', value: (row) => row.ownerName || '-' },
    { key: 'chassisNumber', label: 'Şase No', value: (row) => row.chassisNumber || '-' },
    { key: 'engineNumber', label: 'Motor No', value: (row) => row.engineNumber || '-' },
    { key: 'color', label: 'Renk', value: (row) => row.color || '-' },
    { key: 'responsibleName', label: 'Sorumlu', value: (row) => row.responsibleName || '-' },
    { key: 'responsiblePhone', label: 'Telefon', value: (row) => row.responsiblePhone || '-' },
    { key: 'requiresMaintenance', label: 'Bakım Durumu', value: (row) => row.requiresMaintenance ? 'Bakım gerektirir' : 'Bakım gerektirmez' },
    { key: 'custodyStatus', label: 'Zimmet Durumu', value: (row) => row.custodyStatus || 'Boşta' },
    { key: 'currentRecipientName', label: 'Zimmetli Kişi', value: (row) => row.currentRecipientName || '-' },
    { key: 'currentDepartment', label: 'Zimmetli Birim', value: (row) => row.currentDepartment || '-' },
    { key: 'purchaseDate', label: 'Alış Tarihi', value: (row) => row.purchaseDate ? new Date(row.purchaseDate).toLocaleDateString('tr-TR') : '-' },
    { key: 'purchaseCost', label: 'Alış Bedeli', value: (row) => row.purchaseCost == null ? '-' : Number(row.purchaseCost).toLocaleString('tr-TR', { minimumFractionDigits: 2 }) },
    { key: 'isActive', label: 'Durum', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
];
const EMPTY = { code: '', name: '', category: 'Genel', brand: '', model: '', serialNumber: '', plateNumber: '', ownerName: '', currentId: '', chassisNumber: '', engineNumber: '', color: '', responsibleName: '', responsiblePhone: '', requiresMaintenance: false, purchaseDate: '', purchaseCost: '', description: '', isActive: true };
const FILTER_KEYS = { id: 'id', code: 'code', name: 'name', category: 'category', brand: 'brand', model: 'model', serialNumber: 'serialNumber', plateNumber: 'plateNumber', ownerName: 'ownerName', chassisNumber: 'chassisNumber', engineNumber: 'engineNumber', color: 'color', responsibleName: 'responsibleName', responsiblePhone: 'responsiblePhone', requiresMaintenance: 'requiresMaintenance', custodyStatus: 'custodyStatus', currentRecipientName: 'currentRecipientName', currentDepartment: 'currentDepartment', purchaseDate: 'purchaseDate', purchaseCost: 'purchaseCost', isActive: 'status' };
const FILTER_HINTS = { id: 'Ara', code: 'İçerir…', name: 'İçerir…', category: 'İçerir…', brand: 'İçerir…', model: 'İçerir…', serialNumber: 'İçerir…', plateNumber: 'İçerir…', ownerName: 'İçerir…', chassisNumber: 'İçerir…', engineNumber: 'İçerir…', color: 'İçerir…', responsibleName: 'İçerir…', responsiblePhone: 'İçerir…', requiresMaintenance: 'Gerektirir/Gerektirmez', custodyStatus: 'Boşta/Zimmetli', currentRecipientName: 'İçerir…', currentDepartment: 'İçerir…', purchaseDate: 'İçerir…', purchaseCost: 'Ara…', isActive: 'Aktif/Pasif' };
const DEFAULT_WIDTHS = { id: 65, code: 145, name: 200, category: 130, brand: 120, model: 120, serialNumber: 135, plateNumber: 135, ownerName: 150, chassisNumber: 145, engineNumber: 145, color: 100, responsibleName: 145, responsiblePhone: 125, requiresMaintenance: 150, custodyStatus: 125, currentRecipientName: 160, currentDepartment: 140, purchaseDate: 115, purchaseCost: 125, isActive: 85 };
const INPUT_STYLE = { width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b' };
const BUTTON_STYLE = { padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer' };

function FixedAssetsPage({ shortcutMap = { NEW_RECORD: 'Ctrl+A', EDIT_RECORD: 'Ctrl+D' } }) {
    const [assets, setAssets] = useState([]);
    const [currents, setCurrents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [form, setForm] = useState(EMPTY);
    const [editingId, setEditingId] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [filters, setFilters] = useState(Object.fromEntries(KEYS.map((key) => [FILTER_KEYS[key], ''])));
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [columnWidths, setColumnWidths] = useTablePreferences('fixed-assets', DEFAULT_WIDTHS);
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try { return JSON.parse(localStorage.getItem('hys-hidden-columns-fixed-assets')) || []; } catch { return []; }
    });
    const [columnOrder, setColumnOrder] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem('hys-column-order-fixed-assets'));
            return Array.isArray(saved) ? [...saved.filter((key) => KEYS.includes(key)), ...KEYS.filter((key) => !saved.includes(key))] : KEYS;
        } catch { return KEYS; }
    });
    const [draggedColumn, setDraggedColumn] = useState(null);
    const { groupKeys, setGroupKeys } = useTableGrouping('fixed-assets', KEYS);
    const canReadCurrents = hasPermission('currents.read');

    const fetchAssets = useCallback(async () => {
        try {
            setError('');
            const [response, currentsResponse] = await Promise.all([
                apiFetch(API_URL),
                canReadCurrents ? apiFetch(CURRENTS_URL) : Promise.resolve(null),
            ]);
            if (!response.ok) throw new Error('Demirbaş listesi alınamadı.');
            if (currentsResponse && !currentsResponse.ok) throw new Error('Cari sahip listesi alınamadı.');
            setAssets(await response.json());
            setCurrents(currentsResponse ? await currentsResponse.json() : []);
        } catch (fetchError) {
            setError(fetchError.message || 'Demirbaş listesi alınamadı.');
        } finally { setLoading(false); }
    }, [canReadCurrents]);

    useEffect(() => {
        const timeoutId = window.setTimeout(fetchAssets, 0);
        return () => window.clearTimeout(timeoutId);
    }, [fetchAssets]);
    useEffect(() => { localStorage.setItem('hys-hidden-columns-fixed-assets', JSON.stringify(hiddenColumns)); }, [hiddenColumns]);
    useEffect(() => { localStorage.setItem('hys-column-order-fixed-assets', JSON.stringify(columnOrder)); }, [columnOrder]);

    const visibleColumns = useMemo(() => columnOrder.filter((key) => !hiddenColumns.includes(key)), [columnOrder, hiddenColumns]);
    const orderedColumns = useMemo(() => visibleColumns.map((key) => COLUMNS.find((column) => column.key === key)).filter(Boolean), [visibleColumns]);
    const filteredRows = useMemo(() => assets.filter((asset) => KEYS.every((key) => {
        const filter = String(filters[FILTER_KEYS[key]] || '').trim().toLocaleLowerCase('tr-TR');
        if (!filter) return true;
        const column = COLUMNS.find((item) => item.key === key);
        const raw = typeof column.value === 'function' ? column.value(asset) : asset[column.value];
        return String(raw ?? '').toLocaleLowerCase('tr-TR').includes(filter);
    })), [assets, filters]);
    const sortedRows = useMemo(() => sortRows(filteredRows, sortConfig, (row, key) => {
        if (key === 'purchaseDate') return row.purchaseDate ? new Date(row.purchaseDate).getTime() : null;
        if (key === 'purchaseCost') return row.purchaseCost == null ? null : Number(row.purchaseCost);
        if (key === 'isActive') return row.isActive;
        if (key === 'requiresMaintenance') return row.requiresMaintenance;
        if (key === 'custodyStatus') return row.currentRecipientName ? 'Zimmetli' : 'Boşta';
        return row[key];
    }), [filteredRows, sortConfig]);
    const pagination = paginateRows(sortedRows, page, pageSize);
    const selectedAsset = assets.find((asset) => asset.id === selectedId) || null;
    const hasActiveFilter = Object.values(filters).some((value) => String(value).trim() !== '');

    const resizeColumn = (event, key) => {
        event.preventDefault(); event.stopPropagation();
        const startX = event.clientX; const startWidth = columnWidths[key] ?? 120;
        const handleMove = (moveEvent) => setColumnWidths((previous) => ({ ...previous, [key]: Math.max(65, startWidth + moveEvent.clientX - startX) }));
        const handleUp = () => { window.removeEventListener('mousemove', handleMove); window.removeEventListener('mouseup', handleUp); };
        window.addEventListener('mousemove', handleMove); window.addEventListener('mouseup', handleUp);
    };

    const moveColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey || sourceKey === targetKey) return;
        setColumnOrder((current) => {
            const next = current.filter((key) => key !== sourceKey);
            const targetIndex = next.indexOf(targetKey);
            next.splice(targetIndex < 0 ? next.length : targetIndex + (insertBefore ? 0 : 1), 0, sourceKey);
            return next;
        });
        setDraggedColumn(null);
    };

    const openNew = () => { if (!hasPermission('fixed-assets.create')) return; setEditingId(null); setForm({ ...EMPTY }); setError(''); setMessage(''); setModalOpen(true); };
    const openEdit = (asset) => {
        if (!hasPermission('fixed-assets.update')) return;
        setEditingId(asset.id);
        setForm({ ...EMPTY, ...asset, currentId: asset.currentId ? String(asset.currentId) : '', purchaseDate: asset.purchaseDate ? asset.purchaseDate.slice(0, 10) : '', purchaseCost: asset.purchaseCost ?? '' });
        setError(''); setMessage(''); setModalOpen(true);
    };

    const saveAsset = async (event) => {
        event.preventDefault(); setError(''); setMessage('');
        const body = { ...form, currentId: form.currentId ? Number(form.currentId) : null, purchaseCost: form.purchaseCost === '' ? null : Number(form.purchaseCost), purchaseDate: form.purchaseDate || null };
        try {
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
                method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
            });
            if (!response.ok) {
                let details = await response.text();
                try { details = JSON.parse(details); } catch { /* Keep the plain API message. */ }
                throw new Error(typeof details === 'string' ? details : details.title || Object.values(details.errors || {}).flat().join(' ') || 'Demirbaş kaydedilemedi.');
            }
            setModalOpen(false); setMessage(editingId ? 'Demirbaş güncellendi.' : 'Demirbaş eklendi.'); await fetchAssets();
        } catch (saveError) { setError(saveError.message); }
    };

    const panelStyle = { padding: '18px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#fff' };
    const setFilter = (key, value) => { setFilters((current) => ({ ...current, [FILTER_KEYS[key]]: value })); setPage(1); };
    const clearFilters = () => { setFilters(Object.fromEntries(KEYS.map((key) => [FILTER_KEYS[key], '']))); setPage(1); };
    const formatCell = (asset, key) => {
        if (key === 'purchaseDate') return asset.purchaseDate ? new Date(asset.purchaseDate).toLocaleDateString('tr-TR') : '-';
        if (key === 'purchaseCost') return asset.purchaseCost == null ? '-' : Number(asset.purchaseCost).toLocaleString('tr-TR', { minimumFractionDigits: 2 });
        if (key === 'custodyStatus') return <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', background: asset.currentRecipientName ? '#fef3c7' : '#dcfce7', color: asset.currentRecipientName ? '#92400e' : '#166534' }}>{asset.currentRecipientName ? 'Zimmetli' : 'Boşta'}</span>;
        if (key === 'isActive') return <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', background: asset.isActive ? '#dcfce7' : '#fee2e2', color: asset.isActive ? '#166534' : '#991b1b' }}>{asset.isActive ? 'Aktif' : 'Pasif'}</span>;
        if (key === 'requiresMaintenance') return <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', background: asset.requiresMaintenance ? '#dbeafe' : '#f1f5f9', color: asset.requiresMaintenance ? '#1e40af' : '#475569' }}>{asset.requiresMaintenance ? 'Gerektirir' : 'Gerektirmez'}</span>;
        return asset[key] ?? '-';
    };
    const ownerOptions = currents.slice();
    if (form.currentId && !ownerOptions.some((current) => String(current.id) === form.currentId)) {
        ownerOptions.push({ id: Number(form.currentId), code: '', name: form.ownerName || 'Pasif cari', isActive: false });
    }

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left', color: '#1e293b' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px', gap: '14px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '18px' }}>
                                Varlık Tanımları
                        <ExcelExportButton permissionModule="fixed-assets" rows={sortedRows} columnWidths={columnWidths} fileName="Demirbas_Listesi" sheetName="Demirbaşlar" columns={orderedColumns.map((column) => ({ key: column.key, header: column.label, value: column.value }))} />
                        <ColumnVisibilityMenu columns={COLUMNS} hiddenColumns={hiddenColumns} setHiddenColumns={setHiddenColumns} draggedColumn={draggedColumn} setDraggedColumn={setDraggedColumn} />
                    </h2>
                    <div style={{ fontSize: '13px', color: '#64748b' }}>
                        Filtrelenen: <strong>{filteredRows.length}</strong> / Toplam: <strong>{assets.length}</strong>
                        {hasActiveFilter && <button type="button" onClick={clearFilters} style={{ marginLeft: '10px', padding: '4px 10px', fontSize: '12px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer' }}>Filtreleri Temizle</button>}
                    </div>
                </div>
                {error && <div role="alert" style={{ ...panelStyle, marginBottom: '10px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
                {message && <div role="status" style={{ ...panelStyle, marginBottom: '10px', background: '#dcfce7', color: '#166534' }}>{message}</div>}
                <ColumnGroupingBar columns={COLUMNS} groupKeys={groupKeys} setGroupKeys={setGroupKeys} permissionModule="fixed-assets" />
                <div style={{ ...panelStyle, padding: 0, overflow: 'auto' }}>
                    {loading ? <div style={{ padding: '24px' }}>Demirbaşlar yükleniyor…</div> : (
                        <table style={{ width: '100%', minWidth: '900px', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                            <colgroup>{orderedColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? DEFAULT_WIDTHS[column.key]}px` }} />)}</colgroup>
                            <thead>
                                <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {orderedColumns.map((column) => <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig} onSort={(key, event) => { setSortConfig((previous) => toggleSort(previous, key, event?.shiftKey)); setPage(1); }} onResizeStart={(event) => resizeColumn(event, column.key)} onColumnDragStart={setDraggedColumn} onColumnDrop={moveColumn} style={{ width: `${columnWidths[column.key] ?? DEFAULT_WIDTHS[column.key]}px`, textAlign: 'left' }} />)}
                                </tr>
                                <tr>{orderedColumns.map((column) => <th key={column.key} style={{ padding: '4px', background: '#fff' }}>{column.key === 'isActive' ? <select value={filters.status} onChange={(event) => setFilter(column.key, event.target.value)} style={INPUT_STYLE}><option value="">Tümü</option><option value="aktif">Aktif</option><option value="pasif">Pasif</option></select> : <input value={filters[FILTER_KEYS[column.key]]} onChange={(event) => setFilter(column.key, event.target.value)} placeholder={FILTER_HINTS[column.key]} style={INPUT_STYLE} />}</th>)}</tr>
                            </thead>
                            <tbody>
                                {pagination.pagedRows.length === 0 ? <tr><td colSpan={Math.max(1, orderedColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>{assets.length ? 'Filtreye uygun demirbaş bulunamadı.' : 'Henüz demirbaş kaydı yok.'}</td></tr> : (
                                    <GroupedTableRows rows={pagination.pagedRows} groupKeys={groupKeys.filter((key) => !hiddenColumns.includes(key))} columns={COLUMNS} getGroupValue={(row, key) => row[key]} colSpan={orderedColumns.length} renderRow={(asset) => <tr key={asset.id} onClick={() => setSelectedId(asset.id)} onDoubleClick={() => openEdit(asset)} title={`Seçmek için tıkla, düzenlemek için ${shortcutMap.EDIT_RECORD} / çift tıkla`} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: asset.id === selectedId ? '#dbeafe' : '#fff', cursor: 'pointer' }}>{orderedColumns.map((column) => <td key={column.key} style={{ padding: '9px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{formatCell(asset, column.key)}</td>)}</tr>} />
                                )}
                            </tbody>
                        </table>
                    )}
                </div>
                <div style={{ marginTop: '10px' }}><PaginationBar page={pagination.safePage} totalPages={pagination.totalPages} totalCount={pagination.totalCount} pageSize={pagination.safeSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} /></div>
                <div style={{ display: 'flex', gap: '10px', marginTop: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button type="button" onClick={openNew} disabled={!hasPermission('fixed-assets.create')} style={{ padding: '10px 20px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>+ Ekle ({shortcutMap.NEW_RECORD})</button>
                    <button type="button" onClick={() => selectedAsset && openEdit(selectedAsset)} disabled={!selectedAsset || !hasPermission('fixed-assets.update')} style={{ padding: '10px 20px', backgroundColor: selectedAsset ? '#0f766e' : '#cbd5e1', color: selectedAsset ? '#ffffff' : '#64748b', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: selectedAsset ? 'pointer' : 'not-allowed' }}>✎ Düzenle ({shortcutMap.EDIT_RECORD})</button>
                    <span style={{ fontSize: '12px', color: '#64748b', marginLeft: 'auto' }}>Satırı seçip düzenleyebilir veya çift tıklayabilirsin.</span>
                </div>

            {modalOpen && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', padding: '18px', background: '#0f172a80' }}>
                <form onSubmit={saveAsset} style={{ width: 'min(720px, 96vw)', maxHeight: '92vh', overflowY: 'auto', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                    <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{editingId ? 'Demirbaş Kartını Düzenle' : 'Yeni Demirbaş Kartı'}</h2>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                        {[['code', 'Varlık Kodu', true, 40], ['name', 'Varlık Adı', true, 150], ['category', 'Kategori', true, 80], ['brand', 'Marka', false, 100], ['model', 'Model', false, 100], ['serialNumber', 'Seri Numarası', false, 100], ['plateNumber', 'Kapı / Plaka No', false, 50], ['chassisNumber', 'Şase No', false, 100], ['engineNumber', 'Motor No', false, 100], ['color', 'Renk', false, 80], ['responsibleName', 'Sorumlu', false, 100], ['responsiblePhone', 'Telefon', false, 40]].map(([key, label, required, maxLength]) => <label key={key} style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>{label}<input required={!!required} maxLength={maxLength} value={form[key] || ''} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} /></label>)}
                        {canReadCurrents ? (
                            <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>Cari / Araç Sahibi
                                <select value={form.currentId} onChange={(event) => {
                                    const current = ownerOptions.find((item) => String(item.id) === event.target.value);
                                    setForm((previous) => ({ ...previous, currentId: event.target.value, ownerName: current?.name || '' }));
                                }} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }}>
                                    <option value="">Cari seçilmedi</option>
                                    {ownerOptions.map((current) => <option key={current.id} value={current.id} disabled={current.isActive === false}>{current.code ? `${current.code} - ` : ''}{current.name}{current.isActive === false ? ' (Pasif)' : ''}</option>)}
                                </select>
                            </label>
                        ) : (
                            <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>Araç Sahibi
                                <input maxLength={150} readOnly={!!form.currentId} value={form.ownerName || ''} onChange={(event) => setForm((current) => ({ ...current, ownerName: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400, background: form.currentId ? '#f1f5f9' : '#fff' }} />
                                <span style={{ display: 'block', marginTop: '4px', fontSize: '11px', fontWeight: 400, color: '#64748b' }}>Cari seçimi için Cari görüntüleme yetkisi gerekir.</span>
                            </label>
                        )}
                        <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>Alış Tarihi<input type="date" value={form.purchaseDate || ''} onChange={(event) => setForm((current) => ({ ...current, purchaseDate: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} /></label>
                        <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>Alış Bedeli<input type="number" min="0" step="0.01" value={form.purchaseCost ?? ''} onChange={(event) => setForm((current) => ({ ...current, purchaseCost: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} /></label>
                    </div>
                    <label style={{ display: 'block', marginTop: '12px', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Açıklama<textarea value={form.description || ''} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} rows={3} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400, resize: 'vertical' }} /></label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '14px 0 8px' }}><input type="checkbox" checked={!!form.requiresMaintenance} onChange={(event) => setForm((current) => ({ ...current, requiresMaintenance: event.target.checked }))} /> Bakım gerektirir; İş Emri varlık listesinde göster</label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '8px 0 14px' }}><input type="checkbox" checked={!!form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} /> Aktif</label>
                    {error && <div role="alert" style={{ marginBottom: '12px', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}><button type="button" onClick={() => setModalOpen(false)} style={BUTTON_STYLE}>İptal</button><button type="submit" style={{ ...BUTTON_STYLE, border: 0, background: '#2563eb', color: '#fff' }}>Kaydet</button></div>
                </form>
            </div>}
        </div>
    );
}

export default FixedAssetsPage;
