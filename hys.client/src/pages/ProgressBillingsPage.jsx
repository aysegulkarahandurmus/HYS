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

const API_URL = 'https://localhost:7027/api/progress-billings';
const CONTRACTS_URL = 'https://localhost:7027/api/sales-contracts';
const KEYS = ['id', 'documentNo', 'contractNumber', 'contractName', 'customerName', 'documentDate', 'periodStart', 'periodEnd', 'status', 'lineCount', 'totalAmount'];
const today = () => new Date().toISOString().slice(0, 10);
const dateLabel = (value) => value ? new Date(value).toLocaleDateString('tr-TR') : '-';
const amountLabel = (amount, currency) => `${Number(amount || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${currency || ''}`.trim();
const statusLabel = (status) => status === 'Approved' ? 'Onaylandı' : 'Taslak';
const COLUMNS = [
    { key: 'id', label: 'ID', value: 'id' },
    { key: 'documentNo', label: 'Hakediş No', value: 'documentNo' },
    { key: 'contractNumber', label: 'Sözleşme No', value: 'contractNumber' },
    { key: 'contractName', label: 'Sözleşme', value: 'contractName' },
    { key: 'customerName', label: 'Müşteri', value: 'customerName' },
    { key: 'documentDate', label: 'Belge Tarihi', value: (row) => dateLabel(row.documentDate) },
    { key: 'periodStart', label: 'Dönem Başlangıç', value: (row) => dateLabel(row.periodStart) },
    { key: 'periodEnd', label: 'Dönem Bitiş', value: (row) => dateLabel(row.periodEnd) },
    { key: 'status', label: 'Durum', value: (row) => statusLabel(row.status) },
    { key: 'lineCount', label: 'Kalem', value: (row) => row.lines?.length ?? 0 },
    { key: 'totalAmount', label: 'Toplam', value: (row) => amountLabel(row.totalAmount, row.currencyCode) },
];
const WIDTHS = { id: 55, documentNo: 135, contractNumber: 130, contractName: 180, customerName: 170, documentDate: 110, periodStart: 120, periodEnd: 120, status: 105, lineCount: 80, totalAmount: 145 };
const INPUT = { width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b' };
const BUTTON = { padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer' };
const EMPTY_LINE = () => ({ unitPriceId: '', quantity: '' });
const newForm = () => {
    const date = today();
    return { documentNo: `HK-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`, contractId: '', documentDate: date, periodStart: date, periodEnd: date, note: '', lines: [EMPTY_LINE()] };
};

async function getError(response, fallback) {
    const text = await response.text();
    try { const data = JSON.parse(text); return data.title || data.detail || Object.values(data.errors || {}).flat().join(' ') || fallback; }
    catch { return text || fallback; }
}

function ProgressBillingsPage() {
    const [documents, setDocuments] = useState([]);
    const [contracts, setContracts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(newForm);
    const [filters, setFilters] = useState(Object.fromEntries(KEYS.map((key) => [key, ''])));
    const [statusFilter, setStatusFilter] = useState('all');
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [columnWidths, setColumnWidths] = useTablePreferences('progress-billings', WIDTHS);
    const [hiddenColumns, setHiddenColumns] = useState(() => { try { return JSON.parse(localStorage.getItem('hys-hidden-columns-progress-billings')) || []; } catch { return []; } });
    const [columnOrder, setColumnOrder] = useState(() => {
        try { const saved = JSON.parse(localStorage.getItem('hys-column-order-progress-billings')); return Array.isArray(saved) ? [...saved.filter((key) => KEYS.includes(key)), ...KEYS.filter((key) => !saved.includes(key))] : KEYS; }
        catch { return KEYS; }
    });
    const [draggedColumn, setDraggedColumn] = useState(null);
    const { groupKeys, setGroupKeys } = useTableGrouping('progress-billings', KEYS);

    const fetchData = useCallback(async () => {
        try {
            setError('');
            const [documentsResponse, contractsResponse] = await Promise.all([apiFetch(API_URL), apiFetch(CONTRACTS_URL)]);
            if (!documentsResponse.ok || !contractsResponse.ok) throw new Error('Hakediş veya sözleşme kayıtları alınamadı.');
            const [documentData, contractData] = await Promise.all([documentsResponse.json(), contractsResponse.json()]);
            setDocuments(documentData); setContracts(contractData);
        } catch (fetchError) { setError(fetchError.message); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => {
        const timeoutId = window.setTimeout(fetchData, 0);
        return () => window.clearTimeout(timeoutId);
    }, [fetchData]);
    useEffect(() => { localStorage.setItem('hys-hidden-columns-progress-billings', JSON.stringify(hiddenColumns)); }, [hiddenColumns]);
    useEffect(() => { localStorage.setItem('hys-column-order-progress-billings', JSON.stringify(columnOrder)); }, [columnOrder]);

    const visibleColumns = useMemo(() => columnOrder.filter((key) => !hiddenColumns.includes(key)), [columnOrder, hiddenColumns]);
    const orderedColumns = useMemo(() => visibleColumns.map((key) => COLUMNS.find((column) => column.key === key)).filter(Boolean), [visibleColumns]);
    const selectedDocument = documents.find((document) => document.id === selectedId) || null;
    const selectedContract = contracts.find((contract) => contract.id === Number(form.contractId)) || null;
    const selectedDraft = selectedDocument?.status === 'Draft';
    const availablePrices = selectedContract?.unitPrices || [];
    const hasActiveFilter = statusFilter !== 'all' || Object.values(filters).some((value) => String(value).trim() !== '');

    const filteredRows = useMemo(() => documents.filter((document) => {
        if (statusFilter === 'draft' && document.status !== 'Draft') return false;
        if (statusFilter === 'approved' && document.status !== 'Approved') return false;
        return KEYS.every((key) => {
            const filter = String(filters[key] || '').trim().toLocaleLowerCase('tr-TR');
            if (!filter) return true;
            const column = COLUMNS.find((item) => item.key === key);
            const value = typeof column.value === 'function' ? column.value(document) : document[column.value];
            return String(value ?? '').toLocaleLowerCase('tr-TR').includes(filter);
        });
    }), [documents, filters, statusFilter]);
    const sortedRows = useMemo(() => sortRows(filteredRows, sortConfig, (row, key) => {
        if (key === 'documentDate' || key === 'periodStart' || key === 'periodEnd') return row[key] ? new Date(row[key]).getTime() : null;
        if (key === 'lineCount') return row.lines?.length || 0;
        if (key === 'totalAmount') return Number(row.totalAmount || 0);
        if (key === 'status') return statusLabel(row.status);
        return row[key];
    }), [filteredRows, sortConfig]);
    const pagination = paginateRows(sortedRows, page, pageSize);
    const formTotal = form.lines.reduce((sum, line) => {
        const price = availablePrices.find((item) => item.id === Number(line.unitPriceId));
        return sum + (price ? Number(line.quantity || 0) * Number(price.unitPrice) : 0);
    }, 0);

    const resizeColumn = (event, key) => {
        event.preventDefault(); event.stopPropagation(); const startX = event.clientX; const startWidth = columnWidths[key] ?? 120;
        const move = (moveEvent) => setColumnWidths((previous) => ({ ...previous, [key]: Math.max(55, startWidth + moveEvent.clientX - startX) }));
        const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
        window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    };
    const moveColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey || sourceKey === targetKey) return;
        setColumnOrder((current) => { const next = current.filter((key) => key !== sourceKey); const target = next.indexOf(targetKey); next.splice(target < 0 ? next.length : target + (insertBefore ? 0 : 1), 0, sourceKey); return next; });
        setDraggedColumn(null);
    };
    const clearFilters = () => { setFilters(Object.fromEntries(KEYS.map((key) => [key, '']))); setStatusFilter('all'); setPage(1); };
    const openNew = () => { if (!hasPermission('progress-billings.create')) return; setEditingId(null); setForm(newForm()); setError(''); setMessage(''); setModalOpen(true); };
    const openEdit = (document) => {
        if (!hasPermission('progress-billings.update')) return;
        if (document.status !== 'Draft') return;
        const contract = contracts.find((item) => item.id === document.contractId);
        if (!contract) { setError('Hakediş sözleşmesi bulunamadı.'); return; }
        const mappedLines = document.lines.map((line) => {
            const price = contract.unitPrices.find((item) => item.code === line.priceCode);
            return { unitPriceId: price?.id || '', quantity: String(line.quantity) };
        });
        setEditingId(document.id);
        setForm({ documentNo: document.documentNo, contractId: String(document.contractId), documentDate: document.documentDate.slice(0, 10), periodStart: document.periodStart.slice(0, 10), periodEnd: document.periodEnd.slice(0, 10), note: document.note || '', lines: mappedLines });
        setError(mappedLines.some((line) => !line.unitPriceId) ? 'Bazı eski kalem kodları sözleşmenin güncel birim fiyat listesinde bulunamadı.' : '');
        setMessage(''); setModalOpen(true);
    };
    const changeContract = (contractId) => setForm((current) => ({ ...current, contractId, lines: [EMPTY_LINE()] }));
    const updateLine = (index, key, value) => setForm((current) => ({ ...current, lines: current.lines.map((line, rowIndex) => rowIndex === index ? { ...line, [key]: value } : line) }));

    const saveDocument = async (event) => {
        event.preventDefault(); setSaving(true); setError(''); setMessage('');
        try {
            const payload = { ...form, contractId: Number(form.contractId), lines: form.lines.map((line) => ({ unitPriceId: Number(line.unitPriceId), quantity: Number(line.quantity) })) };
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, { method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (!response.ok) throw new Error(await getError(response, 'Hakediş kaydedilemedi.'));
            setModalOpen(false); setMessage(editingId ? 'Taslak hakediş güncellendi.' : 'Taslak hakediş oluşturuldu.'); await fetchData();
        } catch (saveError) { setError(saveError.message); }
        finally { setSaving(false); }
    };
    const approveDocument = async () => {
        if (!selectedDocument || selectedDocument.status !== 'Draft') return;
        if (!window.confirm(`“${selectedDocument.documentNo}” hakedişini onaylamak istiyor musun? Onaylanan kayıt düzenlenemez.`)) return;
        setError(''); setMessage('');
        try {
            const response = await apiFetch(`${API_URL}/${selectedDocument.id}/approve`, { method: 'POST' });
            if (!response.ok) throw new Error(await getError(response, 'Hakediş onaylanamadı.'));
            setMessage('Hakediş onaylandı; artık değiştirilemez.'); await fetchData();
        } catch (approveError) { setError(approveError.message); }
    };

    return (
        <div style={{ padding: '24px 32px', background: '#fff', minHeight: 'calc(100vh - 58px)', color: '#1e293b' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', flexWrap: 'wrap', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '18px' }}>Hakediş &amp; Satış İşlemleri
                    <ExcelExportButton permissionModule="progress-billings" rows={sortedRows} columnWidths={columnWidths} fileName="Hakedis_Listesi" sheetName="Hakedişler" columns={orderedColumns.map((column) => ({ key: column.key, header: column.label, value: column.value }))} />
                    <ColumnVisibilityMenu columns={COLUMNS} hiddenColumns={hiddenColumns} setHiddenColumns={setHiddenColumns} draggedColumn={draggedColumn} setDraggedColumn={setDraggedColumn} />
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '13px' }}><span>Filtrelenen: <strong>{filteredRows.length}</strong> / Toplam: <strong>{documents.length}</strong></span>{hasActiveFilter && <button type="button" onClick={clearFilters} style={{ ...BUTTON, padding: '4px 10px', fontSize: '12px' }}>Filtreleri Temizle</button>}</div>
            </div>
            {error && <div role="alert" style={{ marginBottom: '12px', padding: '12px', borderRadius: '7px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
            {message && <div role="status" style={{ marginBottom: '12px', padding: '12px', borderRadius: '7px', background: '#dcfce7', color: '#166534' }}>{message}</div>}
            <ColumnGroupingBar columns={COLUMNS} groupKeys={groupKeys} setGroupKeys={setGroupKeys} permissionModule="progress-billings" />
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                {loading ? <div style={{ padding: '24px' }}>Hakedişler yükleniyor…</div> : <table style={{ width: `${orderedColumns.reduce((sum, column) => sum + (columnWidths[column.key] ?? WIDTHS[column.key]), 0)}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                    <colgroup>{orderedColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? WIDTHS[column.key]}px` }} />)}</colgroup>
                    <thead>
                        <tr style={{ background: '#f1f5f9' }}>{orderedColumns.map((column) => <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig} onSort={(key, event) => { setSortConfig((current) => toggleSort(current, key, event.shiftKey)); setPage(1); }} onResizeStart={(event) => resizeColumn(event, column.key)} onColumnDragStart={setDraggedColumn} onColumnDrop={moveColumn} style={{ width: `${columnWidths[column.key] ?? WIDTHS[column.key]}px` }} />)}</tr>
                        <tr style={{ background: '#f8fafc' }}>{orderedColumns.map((column) => <th key={column.key} style={{ padding: '5px' }}><input value={filters[column.key]} onChange={(event) => { setFilters((current) => ({ ...current, [column.key]: event.target.value })); setPage(1); }} placeholder="İçerir…" style={INPUT} /></th>)}</tr>
                        <tr><th colSpan={orderedColumns.length} style={{ padding: '6px', textAlign: 'left', fontWeight: 400 }}><label style={{ color: '#475569', fontSize: '12px' }}>Durum: <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} style={{ ...INPUT, width: 'auto', marginLeft: '5px' }}><option value="all">Tümü</option><option value="draft">Taslak</option><option value="approved">Onaylandı</option></select></label></th></tr>
                    </thead>
                    <tbody>{pagination.pagedRows.length === 0 ? <tr><td colSpan={orderedColumns.length || 1} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>{documents.length ? 'Filtreye uygun hakediş bulunamadı.' : 'Henüz hakediş kaydı yok.'}</td></tr> : <GroupedTableRows rows={pagination.pagedRows} groupKeys={groupKeys.filter((key) => !hiddenColumns.includes(key))} columns={COLUMNS} getGroupValue={(row, key) => key === 'status' ? statusLabel(row.status) : key === 'lineCount' ? row.lines?.length || 0 : key === 'totalAmount' ? amountLabel(row.totalAmount, row.currencyCode) : row[key]} colSpan={orderedColumns.length} renderRow={(document) => <tr key={document.id} onClick={() => setSelectedId(document.id)} onDoubleClick={() => openEdit(document)} style={{ borderBottom: '1px solid #e2e8f0', background: document.id === selectedId ? '#dbeafe' : '#fff', cursor: 'pointer' }} title={document.status === 'Draft' ? 'Düzenlemek için çift tıkla' : 'Onaylı hakediş'}>{orderedColumns.map((column) => <td key={column.key} style={{ padding: '9px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{column.key === 'status' ? <span style={{ color: document.status === 'Approved' ? '#15803d' : '#a16207' }}>{statusLabel(document.status)}</span> : typeof column.value === 'function' ? column.value(document) : column.key === 'lineCount' ? document.lines?.length || 0 : document[column.value] ?? '-'}</td>)}</tr>} />}</tbody>
                </table>}
            </div>
            <div style={{ marginTop: '10px' }}><PaginationBar page={pagination.safePage} totalPages={pagination.totalPages} totalCount={pagination.totalCount} pageSize={pagination.safeSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} /></div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', alignItems: 'center', flexWrap: 'wrap' }}><button type="button" onClick={openNew} disabled={!hasPermission('progress-billings.create') || contracts.filter((contract) => contract.isActive).length === 0} style={{ padding: '10px 20px', background: contracts.some((contract) => contract.isActive) ? '#2563eb' : '#cbd5e1', color: '#fff', border: 0, borderRadius: '6px', fontWeight: 600, cursor: contracts.some((contract) => contract.isActive) ? 'pointer' : 'not-allowed' }}>＋ Yeni Hakediş</button><button type="button" disabled={!selectedDraft || !hasPermission('progress-billings.update')} onClick={() => selectedDocument && openEdit(selectedDocument)} style={{ padding: '10px 20px', background: selectedDraft ? '#0f766e' : '#cbd5e1', color: selectedDraft ? '#fff' : '#64748b', border: 0, borderRadius: '6px', fontWeight: 600, cursor: selectedDraft ? 'pointer' : 'not-allowed' }}>✎ Taslağı Düzenle</button><button type="button" disabled={!selectedDraft || !hasPermission('progress-billings.approve')} onClick={approveDocument} style={{ padding: '10px 20px', background: selectedDraft ? '#7c3aed' : '#cbd5e1', color: selectedDraft ? '#fff' : '#64748b', border: 0, borderRadius: '6px', fontWeight: 600, cursor: selectedDraft ? 'pointer' : 'not-allowed' }}>✓ Onayla</button><span style={{ marginLeft: 'auto', color: '#64748b', fontSize: '12px' }}>Onaylanan hakediş kilitlenir; fatura ve tahsilat adımı bu kapsamda değildir.</span></div>

            {modalOpen && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', padding: '18px', background: '#0f172a80' }}>
                <form onSubmit={saveDocument} style={{ width: 'min(900px, 96vw)', maxHeight: '94vh', overflowY: 'auto', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                    <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{editingId ? 'Hakediş Taslağını Düzenle' : 'Yeni Hakediş Taslağı'}</h2>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                        <label style={{ fontSize: '13px', fontWeight: 600 }}>Hakediş No<input required maxLength={40} value={form.documentNo} onChange={(event) => setForm((current) => ({ ...current, documentNo: event.target.value }))} style={{ ...INPUT, marginTop: '5px' }} /></label>
                        <label style={{ fontSize: '13px', fontWeight: 600 }}>Sözleşme<select required value={form.contractId} onChange={(event) => changeContract(event.target.value)} style={{ ...INPUT, marginTop: '5px' }}><option value="">Sözleşme seçin</option>{contracts.filter((contract) => contract.isActive).map((contract) => <option key={contract.id} value={contract.id}>{contract.number} · {contract.name}</option>)}</select></label>
                        <label style={{ fontSize: '13px', fontWeight: 600 }}>Belge Tarihi<input required type="date" value={form.documentDate} onChange={(event) => setForm((current) => ({ ...current, documentDate: event.target.value }))} style={{ ...INPUT, marginTop: '5px' }} /></label>
                        <label style={{ fontSize: '13px', fontWeight: 600 }}>Dönem Başlangıcı<input required type="date" value={form.periodStart} onChange={(event) => setForm((current) => ({ ...current, periodStart: event.target.value }))} style={{ ...INPUT, marginTop: '5px' }} /></label>
                        <label style={{ fontSize: '13px', fontWeight: 600 }}>Dönem Bitişi<input required type="date" value={form.periodEnd} onChange={(event) => setForm((current) => ({ ...current, periodEnd: event.target.value }))} style={{ ...INPUT, marginTop: '5px' }} /></label>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', margin: '18px 0 8px' }}><h3 style={{ margin: 0, fontSize: '15px' }}>Hakediş Kalemleri</h3><button type="button" disabled={!selectedContract} onClick={() => setForm((current) => ({ ...current, lines: [...current.lines, EMPTY_LINE()] }))} style={{ ...BUTTON, opacity: selectedContract ? 1 : 0.5 }}>＋ Kalem Ekle</button></div>
                    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: '730px', borderCollapse: 'collapse' }}><thead><tr style={{ background: '#f1f5f9' }}>{['Birim Fiyat', 'Açıklama', 'Birim', 'Miktar', 'Fiyat', 'Tutar', ''].map((label) => <th key={label} style={{ padding: '7px', textAlign: 'left', fontSize: '12px' }}>{label}</th>)}</tr></thead><tbody>{form.lines.map((line, index) => { const price = availablePrices.find((item) => item.id === Number(line.unitPriceId)); return <tr key={index}><td style={{ padding: '4px' }}><select required value={line.unitPriceId} onChange={(event) => updateLine(index, 'unitPriceId', event.target.value)} style={INPUT}><option value="">Seçin</option>{availablePrices.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.description}</option>)}</select></td><td style={{ padding: '4px', fontSize: '12px' }}>{price?.description || '-'}</td><td style={{ padding: '4px', fontSize: '12px' }}>{price?.unit || '-'}</td><td style={{ padding: '4px' }}><input required type="number" min="0.0001" step="0.0001" value={line.quantity} onChange={(event) => updateLine(index, 'quantity', event.target.value)} style={INPUT} /></td><td style={{ padding: '4px', whiteSpace: 'nowrap', fontSize: '12px' }}>{price ? amountLabel(price.unitPrice, selectedContract?.currencyCode) : '-'}</td><td style={{ padding: '4px', whiteSpace: 'nowrap', fontSize: '12px' }}>{price ? amountLabel(Number(line.quantity || 0) * price.unitPrice, selectedContract?.currencyCode) : '-'}</td><td style={{ padding: '4px' }}><button type="button" disabled={form.lines.length <= 1} onClick={() => setForm((current) => ({ ...current, lines: current.lines.filter((_, rowIndex) => rowIndex !== index) }))} style={{ ...BUTTON, color: '#b91c1c' }}>Sil</button></td></tr>; })}</tbody></table></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', fontSize: '15px', fontWeight: 700 }}><span>Genel Toplam</span><span>{amountLabel(formTotal, selectedContract?.currencyCode)}</span></div>
                    <label style={{ display: 'block', marginTop: '12px', fontSize: '13px', fontWeight: 600 }}>Not<textarea maxLength={2000} rows={2} value={form.note} onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))} style={{ ...INPUT, marginTop: '5px', resize: 'vertical' }} /></label>
                    {error && <div role="alert" style={{ marginTop: '10px', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px', marginTop: '16px' }}><button type="button" onClick={() => setModalOpen(false)} style={BUTTON}>İptal</button><button type="submit" disabled={saving || !selectedContract || form.lines.some((line) => !line.unitPriceId)} style={{ ...BUTTON, border: 0, background: '#2563eb', color: '#fff' }}>{saving ? 'Kaydediliyor…' : 'Taslak Kaydet'}</button></div>
                </form>
            </div>}
        </div>
    );
}

export default ProgressBillingsPage;
