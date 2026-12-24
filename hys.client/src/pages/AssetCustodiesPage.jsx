import { apiFetch } from '../apiClient';
import { useCallback, useEffect, useMemo, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import ExcelExportButton from '../components/ExcelExportButton';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import GroupedTableRows from '../components/GroupedTableRows';
import useTablePreferences from '../hooks/useTablePreferences';
import useTableGrouping from '../hooks/useTableGrouping';
import { hasPermission } from '../auth/permissionAccess';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ActionButton from '../components/ActionButton';

const API_URL = 'https://localhost:7027/api/asset-custodies';
const ASSETS_URL = 'https://localhost:7027/api/fixedassets';
const KEYS = ['id', 'assetCode', 'assetName', 'recipientName', 'department', 'assignedAt', 'returnedAt', 'status', 'assignmentNote', 'returnNote'];
const formatDate = (value) => value ? new Date(value).toLocaleString('tr-TR') : '-';
const COLUMNS = [
    { key: 'id', label: 'ID', value: 'id' },
    { key: 'assetCode', label: 'Demirbaş Kodu', value: 'assetCode' },
    { key: 'assetName', label: 'Demirbaş Adı', value: 'assetName' },
    { key: 'recipientName', label: 'Teslim Alan', value: 'recipientName' },
    { key: 'department', label: 'Birim', value: (row) => row.department || '-' },
    { key: 'assignedAt', label: 'Zimmet Tarihi', value: (row) => formatDate(row.assignedAt) },
    { key: 'returnedAt', label: 'İade Tarihi', value: (row) => formatDate(row.returnedAt) },
    { key: 'status', label: 'Durum', value: (row) => row.returnedAt ? 'İade Edildi' : 'Zimmette' },
    { key: 'assignmentNote', label: 'Zimmet Notu', value: (row) => row.assignmentNote || '-' },
    { key: 'returnNote', label: 'İade Notu', value: (row) => row.returnNote || '-' },
];
const WIDTHS = { id: 60, assetCode: 135, assetName: 190, recipientName: 160, department: 130, assignedAt: 150, returnedAt: 150, status: 115, assignmentNote: 180, returnNote: 180 };
const INPUT_STYLE = { width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b' };
const BUTTON_STYLE = { padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer' };

function AssetCustodiesPage() {
    const [records, setRecords] = useState([]);
    const [assets, setAssets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [filters, setFilters] = useState(Object.fromEntries(KEYS.map((key) => [key, ''])));
    const [statusFilter, setStatusFilter] = useState('all');
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [columnWidths, setColumnWidths] = useTablePreferences('asset-custodies', WIDTHS);
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try { return JSON.parse(localStorage.getItem('hys-hidden-columns-asset-custodies')) || []; } catch { return []; }
    });
    const [columnOrder, setColumnOrder] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem('hys-column-order-asset-custodies'));
            return Array.isArray(saved) ? [...saved.filter((key) => KEYS.includes(key)), ...KEYS.filter((key) => !saved.includes(key))] : KEYS;
        } catch { return KEYS; }
    });
    const [draggedColumn, setDraggedColumn] = useState(null);
    const [assignOpen, setAssignOpen] = useState(false);
    const [returnOpen, setReturnOpen] = useState(false);
    const [assignment, setAssignment] = useState({ assetId: '', recipientName: '', department: '', assignmentNote: '' });
    const [returnNote, setReturnNote] = useState('');
    const [saving, setSaving] = useState(false);
    const { groupKeys, setGroupKeys } = useTableGrouping('asset-custodies', KEYS);

    const fetchData = useCallback(async () => {
        try {
            setError('');
            const [custodyResponse, assetResponse] = await Promise.all([apiFetch(API_URL), apiFetch(ASSETS_URL)]);
            if (!custodyResponse.ok || !assetResponse.ok) throw new Error('Zimmet veya demirbaş listesi alınamadı.');
            const [custodyData, assetData] = await Promise.all([custodyResponse.json(), assetResponse.json()]);
            setRecords(custodyData);
            setAssets(assetData);
        } catch (fetchError) { setError(fetchError.message || 'Veriler alınamadı.'); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => {
        const timeoutId = window.setTimeout(fetchData, 0);
        return () => window.clearTimeout(timeoutId);
    }, [fetchData]);
    useEffect(() => { localStorage.setItem('hys-hidden-columns-asset-custodies', JSON.stringify(hiddenColumns)); }, [hiddenColumns]);
    useEffect(() => { localStorage.setItem('hys-column-order-asset-custodies', JSON.stringify(columnOrder)); }, [columnOrder]);

    const visibleColumns = useMemo(() => columnOrder.filter((key) => !hiddenColumns.includes(key)), [columnOrder, hiddenColumns]);
    const orderedColumns = useMemo(() => visibleColumns.map((key) => COLUMNS.find((column) => column.key === key)).filter(Boolean), [visibleColumns]);
    const selectedRecord = records.find((record) => record.id === selectedId) || null;
    const availableAssets = assets.filter((asset) => asset.isActive && !records.some((record) => record.assetId === asset.id && !record.returnedAt));
    const hasActiveFilter = statusFilter !== 'all' || Object.values(filters).some((value) => String(value).trim() !== '');

    const filteredRows = useMemo(() => records.filter((record) => {
        const isActive = !record.returnedAt;
        if (statusFilter === 'active' && !isActive) return false;
        if (statusFilter === 'returned' && isActive) return false;
        return KEYS.every((key) => {
            const filter = String(filters[key] || '').trim().toLocaleLowerCase('tr-TR');
            if (!filter) return true;
            const column = COLUMNS.find((item) => item.key === key);
            const value = typeof column.value === 'function' ? column.value(record) : record[column.value];
            return String(value ?? '').toLocaleLowerCase('tr-TR').includes(filter);
        });
    }), [records, filters, statusFilter]);
    const sortedRows = useMemo(() => sortRows(filteredRows, sortConfig, (row, key) => {
        if (key === 'assignedAt' || key === 'returnedAt') return row[key] ? new Date(row[key]).getTime() : null;
        if (key === 'status') return row.returnedAt ? 'İade Edildi' : 'Zimmette';
        return row[key];
    }), [filteredRows, sortConfig]);
    const pagination = paginateRows(sortedRows, page, pageSize);

    const resizeColumn = (event, key) => {
        event.preventDefault(); event.stopPropagation();
        const startX = event.clientX; const startWidth = columnWidths[key] ?? 120;
        const handleMove = (moveEvent) => setColumnWidths((previous) => ({ ...previous, [key]: Math.max(60, startWidth + moveEvent.clientX - startX) }));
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

    const clearFilters = () => { setFilters(Object.fromEntries(KEYS.map((key) => [key, '']))); setStatusFilter('all'); setPage(1); };

    const submitAssignment = async (event) => {
        event.preventDefault(); setSaving(true); setError(''); setMessage('');
        try {
            const response = await apiFetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...assignment, assetId: Number(assignment.assetId) }) });
            if (!response.ok) throw new Error(await response.text() || 'Zimmet kaydedilemedi.');
            setAssignOpen(false); setAssignment({ assetId: '', recipientName: '', department: '', assignmentNote: '' });
            setMessage('Zimmet kaydedildi.'); await fetchData();
        } catch (saveError) { setError(saveError.message); }
        finally { setSaving(false); }
    };

    const submitReturn = async (event) => {
        event.preventDefault();
        if (!selectedRecord) return;
        setSaving(true); setError(''); setMessage('');
        try {
            const response = await apiFetch(`${API_URL}/${selectedRecord.id}/return`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnNote }) });
            if (!response.ok) throw new Error(await response.text() || 'İade kaydedilemedi.');
            setReturnOpen(false); setReturnNote(''); setMessage('Demirbaş iadesi kaydedildi.'); await fetchData();
        } catch (saveError) { setError(saveError.message); }
        finally { setSaving(false); }
    };

    const printCustodyReceipt = (record) => {
        if (!record) return;
        const printWindow = window.open('', '_blank', 'width=900,height=720');
        if (!printWindow) {
            setError('Zimmet tutanağını açmak için tarayıcıda açılır pencerelere izin ver.');
            return;
        }
        const escapeHtml = (value) => String(value ?? '-').replace(/[&<>"']/g, (character) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
        })[character]);
        const returned = Boolean(record.returnedAt);
        const printDate = (value) => value ? escapeHtml(new Date(value).toLocaleString('tr-TR')) : '-';
        printWindow.document.open();
        printWindow.onload = () => printWindow.print();
        printWindow.document.write(`<!doctype html>
            <html lang="tr"><head><meta charset="utf-8"><title>Zimmet Tutanağı - ${escapeHtml(record.assetCode)}</title>
            <style>
                @page { size: A4; margin: 18mm; }
                body { font-family: Arial, sans-serif; color: #172033; font-size: 12pt; }
                h1 { text-align: center; font-size: 18pt; margin: 0 0 8px; }
                .sub { text-align: center; color: #475569; margin-bottom: 26px; }
                .meta { display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 10pt; }
                table { width: 100%; border-collapse: collapse; margin: 12px 0 20px; }
                th, td { border: 1px solid #64748b; padding: 9px; text-align: left; vertical-align: top; }
                th { width: 30%; background: #f1f5f9; }
                p { line-height: 1.6; }
                .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 35px; margin-top: 60px; text-align: center; }
                .sign { border-top: 1px solid #334155; padding-top: 8px; min-height: 55px; }
                .return { margin-top: 30px; padding-top: 16px; border-top: 1px dashed #64748b; }
            </style></head><body>
            <h1>DEMİRBAŞ ZİMMET TUTANAĞI</h1><div class="sub">HYS · Form No: ZM-${escapeHtml(record.id)}</div>
            <div class="meta"><span>Zimmet tarihi: <strong>${printDate(record.assignedAt)}</strong></span><span>Durum: <strong>${returned ? 'İade edildi' : 'Zimmette'}</strong></span></div>
            <table><tbody>
                <tr><th>Demirbaş Kodu</th><td>${escapeHtml(record.assetCode)}</td></tr>
                <tr><th>Demirbaş Adı</th><td>${escapeHtml(record.assetName)}</td></tr>
                <tr><th>Seri Numarası</th><td>${escapeHtml(assets.find((asset) => asset.id === record.assetId)?.serialNumber || '-')}</td></tr>
                <tr><th>Teslim Alan</th><td>${escapeHtml(record.recipientName)}</td></tr>
                <tr><th>Birim</th><td>${escapeHtml(record.department || '-')}</td></tr>
                <tr><th>Zimmet Notu</th><td>${escapeHtml(record.assignmentNote || '-')}</td></tr>
            </tbody></table>
            <p>Yukarıda bilgileri bulunan demirbaşı teslim aldım. Kullanım ve korunmasından sorumlu olduğumu, görev veya ihtiyaç sona erdiğinde demirbaşı iade edeceğimi kabul ederim.</p>
            <div class="signatures"><div class="sign">Teslim Eden<br><br>Ad Soyad / İmza</div><div class="sign">Teslim Alan<br><br>${escapeHtml(record.recipientName)} / İmza</div></div>
            ${returned ? `<div class="return"><strong>İADE BİLGİSİ</strong><table><tbody><tr><th>İade Tarihi</th><td>${printDate(record.returnedAt)}</td></tr><tr><th>İade Notu</th><td>${escapeHtml(record.returnNote || '-')}</td></tr></tbody></table><div class="signatures"><div class="sign">İade Eden<br><br>${escapeHtml(record.recipientName)} / İmza</div><div class="sign">İadeyi Teslim Alan<br><br>Ad Soyad / İmza</div></div></div>` : ''}
            </body></html>`);
        printWindow.document.close();
    };

    const panelStyle = { padding: '18px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#fff' };

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left', color: '#1e293b' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px', gap: '14px', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '18px' }}>
                    Zimmet İşlemleri
                    <ExcelExportButton permissionModule="asset-custodies" rows={sortedRows} columnWidths={columnWidths} fileName="Zimmet_Listesi" sheetName="Zimmetler" columns={orderedColumns.map((column) => ({ key: column.key, header: column.label, value: column.value }))} />
                    <ColumnVisibilityMenu columns={COLUMNS} hiddenColumns={hiddenColumns} setHiddenColumns={setHiddenColumns} draggedColumn={draggedColumn} setDraggedColumn={setDraggedColumn} />
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#64748b' }}>
                    <span>Filtrelenen: <strong>{filteredRows.length}</strong> / Toplam: <strong>{records.length}</strong></span>
                    {hasActiveFilter && <button type="button" onClick={clearFilters} style={{ ...BUTTON_STYLE, padding: '4px 10px', fontSize: '12px' }}>Filtreleri Temizle</button>}
                </div>
            </div>

            {error && <div role="alert" style={{ ...panelStyle, marginBottom: '12px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
            {message && <div role="status" style={{ ...panelStyle, marginBottom: '12px', background: '#dcfce7', color: '#166534' }}>{message}</div>}
            <ColumnGroupingBar columns={COLUMNS} groupKeys={groupKeys} setGroupKeys={setGroupKeys} permissionModule="asset-custodies" />
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                {loading ? <div style={{ padding: '24px' }}>Zimmet kayıtları yükleniyor…</div> : <table style={{ width: `${orderedColumns.reduce((total, column) => total + (columnWidths[column.key] ?? WIDTHS[column.key]), 0)}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                    <colgroup>{orderedColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? WIDTHS[column.key]}px` }} />)}</colgroup>
                    <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>{orderedColumns.map((column) => <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig} onSort={(key, event) => { setSortConfig((previous) => toggleSort(previous, key, event.shiftKey)); setPage(1); }} onResizeStart={(event) => resizeColumn(event, column.key)} onColumnDragStart={setDraggedColumn} onColumnDrop={moveColumn} style={{ width: `${columnWidths[column.key] ?? WIDTHS[column.key]}px` }} />)}</tr>
                        <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>{orderedColumns.map((column) => <th key={column.key} style={{ padding: '5px' }}><input value={filters[column.key]} onChange={(event) => { setFilters((current) => ({ ...current, [column.key]: event.target.value })); setPage(1); }} placeholder="İçerir…" style={INPUT_STYLE} /></th>)}</tr>
                        <tr><th colSpan={orderedColumns.length} style={{ padding: '6px', textAlign: 'left', fontWeight: 400 }}><label style={{ fontSize: '12px', color: '#475569' }}>Kayıt durumu: <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} style={{ ...INPUT_STYLE, width: 'auto', marginLeft: '6px' }}><option value="all">Tümü</option><option value="active">Zimmette</option><option value="returned">İade edildi</option></select></label></th></tr>
                    </thead>
                    <tbody>
                        {pagination.pagedRows.length === 0 ? <tr><td colSpan={Math.max(1, orderedColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>{records.length ? 'Filtreye uygun zimmet kaydı bulunamadı.' : 'Henüz zimmet işlemi yok.'}</td></tr> : <GroupedTableRows rows={pagination.pagedRows} groupKeys={groupKeys.filter((key) => !hiddenColumns.includes(key))} columns={COLUMNS} getGroupValue={(row, key) => { const column = COLUMNS.find((item) => item.key === key); return typeof column.value === 'function' ? column.value(row) : row[column.value]; }} colSpan={orderedColumns.length} renderRow={(record) => <tr key={record.id} onClick={() => setSelectedId(record.id)} style={{ borderBottom: '1px solid #e2e8f0', background: selectedId === record.id ? '#dbeafe' : '#fff', cursor: 'pointer' }}>{orderedColumns.map((column) => <td key={column.key} style={{ padding: '9px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{typeof column.value === 'function' ? column.value(record) : record[column.value] ?? '-'}</td>)}</tr>} />}
                    </tbody>
                </table>}
            </div>
            <div style={{ marginTop: '10px' }}><PaginationBar page={pagination.safePage} totalPages={pagination.totalPages} totalCount={pagination.totalCount} pageSize={pagination.safeSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} /></div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => { setError(''); setAssignment({ assetId: '', recipientName: '', department: '', assignmentNote: '' }); setAssignOpen(true); }} disabled={!hasPermission('asset-custodies.create') || availableAssets.length === 0} style={{ padding: '10px 20px', background: availableAssets.length ? '#2563eb' : '#cbd5e1', color: '#fff', border: 0, borderRadius: '6px', fontWeight: 600, cursor: availableAssets.length ? 'pointer' : 'not-allowed' }}>＋ Zimmet Ver</button>
                <button type="button" onClick={() => { setError(''); setReturnOpen(true); }} disabled={!hasPermission('asset-custodies.update') || !selectedRecord || !!selectedRecord.returnedAt} style={{ padding: '10px 20px', background: selectedRecord && !selectedRecord.returnedAt ? '#0f766e' : '#cbd5e1', color: selectedRecord && !selectedRecord.returnedAt ? '#fff' : '#64748b', border: 0, borderRadius: '6px', fontWeight: 600, cursor: selectedRecord && !selectedRecord.returnedAt ? 'pointer' : 'not-allowed' }}>↩ İade Al</button>
                <button type="button" onClick={() => printCustodyReceipt(selectedRecord)} disabled={!selectedRecord || !hasPermission('asset-custodies.export-pdf')} style={{ padding: '10px 20px', background: selectedRecord ? '#475569' : '#cbd5e1', color: '#fff', border: 0, borderRadius: '6px', fontWeight: 600, cursor: selectedRecord ? 'pointer' : 'not-allowed' }}>▤ Zimmet Tutanağı PDF</button>
                <button type="button" onClick={() => printCustodyReceipt(selectedRecord)} disabled={!selectedRecord || !hasPermission('asset-custodies.print')} style={{ padding: '10px 20px', background: selectedRecord ? '#64748b' : '#cbd5e1', color: '#fff', border: 0, borderRadius: '6px', fontWeight: 600, cursor: selectedRecord ? 'pointer' : 'not-allowed' }}>🖨 Yazdır</button>
                <span style={{ marginLeft: 'auto', fontSize: '12px', color: '#64748b' }}>Demirbaş aynı anda yalnızca bir kişiye zimmetlenebilir.</span>
            </div>

            {assignOpen && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAssignOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', padding: '18px', background: '#0f172a80' }}>
                <form onSubmit={submitAssignment} style={{ width: 'min(560px, 96vw)', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                    <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>Demirbaş Zimmetle</h2>
                    <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Demirbaş<select required value={assignment.assetId} onChange={(event) => setAssignment((current) => ({ ...current, assetId: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px' }}><option value="">Demirbaş seçin</option>{availableAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.code} · {asset.name}</option>)}</select></label>
                    <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Teslim alan kişi<input required maxLength={150} value={assignment.recipientName} onChange={(event) => setAssignment((current) => ({ ...current, recipientName: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px' }} /></label>
                    <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Birim<input maxLength={120} value={assignment.department} onChange={(event) => setAssignment((current) => ({ ...current, department: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px' }} /></label>
                    <label style={{ display: 'block', marginBottom: '16px', fontSize: '13px', fontWeight: 600 }}>Zimmet notu<textarea maxLength={2000} rows={3} value={assignment.assignmentNote} onChange={(event) => setAssignment((current) => ({ ...current, assignmentNote: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', resize: 'vertical' }} /></label>
                    {error && <div role="alert" style={{ marginBottom: '12px', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}><ActionButton action="cancel" variant="secondary" onClick={() => setAssignOpen(false)}>İptal</ActionButton><button type="submit" disabled={saving} style={{ ...BUTTON_STYLE, border: 0, background: '#2563eb', color: '#fff' }}>{saving ? 'Kaydediliyor…' : 'Zimmetle'}</button></div>
                </form>
            </div>}

            {returnOpen && selectedRecord && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReturnOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', padding: '18px', background: '#0f172a80' }}>
                <form onSubmit={submitReturn} style={{ width: 'min(500px, 96vw)', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                    <h2 style={{ margin: '0 0 10px', fontSize: '19px' }}>Demirbaş İadesi</h2>
                    <p style={{ color: '#475569', fontSize: '13px' }}>{selectedRecord.assetCode} · {selectedRecord.assetName} / {selectedRecord.recipientName}</p>
                    <label style={{ display: 'block', marginBottom: '16px', fontSize: '13px', fontWeight: 600 }}>İade notu<textarea maxLength={2000} rows={3} value={returnNote} onChange={(event) => setReturnNote(event.target.value)} style={{ ...INPUT_STYLE, marginTop: '5px', resize: 'vertical' }} /></label>
                    {error && <div role="alert" style={{ marginBottom: '12px', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}><ActionButton action="cancel" variant="secondary" onClick={() => setReturnOpen(false)}>İptal</ActionButton><button type="submit" disabled={saving} style={{ ...BUTTON_STYLE, border: 0, background: '#0f766e', color: '#fff' }}>{saving ? 'Kaydediliyor…' : 'İadeyi Kaydet'}</button></div>
                </form>
            </div>}
        </div>
    );
}

export default AssetCustodiesPage;
