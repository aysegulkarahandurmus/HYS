import { apiFetch } from '../apiClient';
import { useCallback, useEffect, useRef, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import useTablePreferences from '../hooks/useTablePreferences';
import { hasPermission } from '../auth/permissionAccess';
import useColumnLayout from '../hooks/useColumnLayout';
import ExcelExportButton from '../components/ExcelExportButton';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import GroupedTableRows from '../components/GroupedTableRows';
import useTableGrouping from '../hooks/useTableGrouping';

const TRANSFERS_URL = 'https://localhost:7027/api/itemmovements/transfers';
const TRANSFER_POST_URL = 'https://localhost:7027/api/itemmovements/transfer';
const BALANCES_URL = 'https://localhost:7027/api/itemmovements/balances';
const WAREHOUSES_URL = 'https://localhost:7027/api/warehouses';
const ITEMS_URL = 'https://localhost:7027/api/items';

const SOURCE_LABELS = {
    1: 'Manuel (Arayüz)',
    2: 'Excel / CSV',
    3: 'Dış ERP Veritabanı',
    4: 'Dış API',
};

const inputStyle = {
    width: '100%',
    padding: '8px',
    boxSizing: 'border-box',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#1e293b',
};

const filterInputStyle = {
    width: '100%',
    padding: '5px 7px',
    boxSizing: 'border-box',
    borderRadius: '4px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#1e293b',
    fontSize: '12px',
    fontWeight: 'normal',
};

const eventToCombo = (e) => {
    const ignoredKeys = ['Control', 'Shift', 'Alt', 'Meta'];
    if (ignoredKeys.includes(e.key)) return null;

    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');

    let keyName = e.key;
    if (keyName === ' ') keyName = 'Space';
    else if (keyName.length === 1) keyName = keyName.toUpperCase();

    parts.push(keyName);
    return parts.join('+');
};

const normalizeCombo = (combo) => (combo || '').trim().toLowerCase();
const todayStr = () => new Date().toISOString().slice(0, 10);
const TRANSFER_COLUMNS = [
    { key: 'documentNo', label: 'Transfer No', filterKey: 'documentNo', placeholder: 'İçerir...', cell: (t) => t.documentNo },
    { key: 'movementDate', label: 'Tarih', filterKey: 'date', placeholder: 'YYYY-AA-GG', cell: (t) => String(t.movementDate || '').slice(0, 10) },
    { key: 'fromWarehouse', label: 'Kaynak Depo (Çıkış)', filterKey: 'fromWarehouse', placeholder: 'İçerir...', cell: (t) => `⬆ ${t.fromWarehouseCode} - ${t.fromWarehouseName}` },
    { key: 'toWarehouse', label: 'Hedef Depo (Giriş)', filterKey: 'toWarehouse', placeholder: 'İçerir...', cell: (t) => `⬇ ${t.toWarehouseCode} - ${t.toWarehouseName}` },
    { key: 'item', label: 'Malzeme', filterKey: 'item', placeholder: 'İçerir...', cell: (t) => `${t.itemCode} - ${t.itemName}` },
    { key: 'quantity', label: 'Miktar', filterKey: 'quantity', placeholder: 'Ara...', cell: (t) => `${t.quantity} ${t.itemUnit}` },
    { key: 'sourceType', label: 'Kaynak', filterKey: 'source', placeholder: 'İçerir...', cell: (t) => SOURCE_LABELS[t.sourceType] || t.sourceType },
    { key: 'description', label: 'Açıklama', filterKey: 'description', placeholder: 'İçerir...', cell: (t) => t.description || '-' },
];
const TRANSFER_COLUMN_KEYS = TRANSFER_COLUMNS.map((column) => column.key);

function WarehouseTransfersPage({ shortcutMap, isShortcutModalOpen, initialEditDocNo, onClearPendingEdit }) {
    const [transfers, setTransfers] = useState([]);
    const [balances, setBalances] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [items, setItems] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [modalError, setModalError] = useState('');
    const [selectedDocNo, setSelectedDocNo] = useState(null);

    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const transferLayout = useColumnLayout('warehouse-transfers', TRANSFER_COLUMN_KEYS);
    const transferGrouping = useTableGrouping('warehouse-transfers', TRANSFER_COLUMN_KEYS);
    const [columnWidths, setColumnWidths] = useTablePreferences('warehouse-transfers', {
        documentNo: 140, movementDate: 120, fromWarehouse: 210, toWarehouse: 210,
        item: 190, quantity: 120, sourceType: 160, description: 190,
    });

    const [filters, setFilters] = useState({
        documentNo: '', date: '', fromWarehouse: '', toWarehouse: '',
        item: '', quantity: '', source: '', description: '',
    });

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingDocNo, setEditingDocNo] = useState(null);
    const [formData, setFormData] = useState({
        documentNo: '', movementDate: todayStr(), fromWarehouseId: '', toWarehouseId: '',
        itemId: '', quantity: '', unitPrice: 0, description: '', sourceType: 1, externalReferenceId: '',
    });

    const [contextMenu, setContextMenu] = useState(null);
    const retryTimerRef = useRef(null);
    const formRef = useRef(null);

    const activeWarehouses = warehouses.filter((w) => w.isActive);
    const activeItems = items.filter((i) => i.isActive);
    const selectedTransfer = transfers.find((t) => t.documentNo === selectedDocNo);

    const activeWarehousesRef = useRef(activeWarehouses);
    const activeItemsRef = useRef(activeItems);
    useEffect(() => {
        activeWarehousesRef.current = activeWarehouses;
        activeItemsRef.current = activeItems;
    }, [activeWarehouses, activeItems]);

    const openAddModal = useCallback(() => {
        if (!hasPermission('warehouse-transfers.create')) return;
        setError('');
        setModalError('');
        if (activeWarehousesRef.current.length < 2 || activeItemsRef.current.length === 0) {
            setError('Depo transferi yapabilmek için en az 2 aktif Depo ve 1 aktif Malzeme Kartı tanımlı olmalıdır.');
            return;
        }
        setEditingDocNo(null);
        setFormData({
            documentNo: '', movementDate: todayStr(),
            fromWarehouseId: activeWarehousesRef.current[0].id, toWarehouseId: activeWarehousesRef.current[1].id,
            itemId: activeItemsRef.current[0].id, quantity: '', unitPrice: 0, description: '', sourceType: 1, externalReferenceId: '',
        });
        setIsModalOpen(true);
    }, []);

    const openEditModal = (trf) => {
        if (!trf || !hasPermission('warehouse-transfers.update')) return;
        setError('');
        setModalError('');
        setEditingDocNo(trf.documentNo);
        setFormData({
            documentNo: trf.documentNo || '',
            movementDate: String(trf.movementDate || '').slice(0, 10) || todayStr(),
            fromWarehouseId: trf.fromWarehouseId,
            toWarehouseId: trf.toWarehouseId,
            itemId: trf.itemId,
            quantity: trf.quantity,
            unitPrice: trf.unitPrice ?? 0,
            description: trf.description || '',
            sourceType: trf.sourceType || 1,
            externalReferenceId: trf.externalReferenceId || '',
        });
        setIsModalOpen(true);
    };

    useEffect(() => {
        const closeMenu = () => setContextMenu(null);
        window.addEventListener('click', closeMenu);
        return () => window.removeEventListener('click', closeMenu);
    }, []);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (isShortcutModalOpen) return;

            const pressedCombo = eventToCombo(e);
            if (!pressedCombo) return;
            const pressed = normalizeCombo(pressedCombo);

            if (pressed === normalizeCombo(shortcutMap.CLOSE_MODAL)) {
                if (isModalOpen || contextMenu) {
                    e.preventDefault();
                    setIsModalOpen(false);
                    setContextMenu(null);
                }
                return;
            }

            if (pressed === normalizeCombo(shortcutMap.SAVE_RECORD)) {
                if (isModalOpen) {
                    e.preventDefault();
                    formRef.current?.requestSubmit();
                }
                return;
            }

            if (pressed === normalizeCombo(shortcutMap.NEW_RECORD)) {
                const tag = e.target?.tagName?.toUpperCase();
                const isTypingInInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
                if (!isModalOpen && !isTypingInInput) {
                    e.preventDefault();
                    openAddModal();
                }
                return;
            }

            if (pressed === normalizeCombo(shortcutMap.EDIT_RECORD)) {
                if (!isModalOpen) {
                    e.preventDefault();
                    if (selectedTransfer) {
                        openEditModal(selectedTransfer);
                    } else {
                        setError('Düzenlemek için önce tablodan bir transfer satırına tıklayıp seçin.');
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isModalOpen, isShortcutModalOpen, selectedTransfer, contextMenu, shortcutMap, activeWarehouses.length, activeItems.length, openAddModal]);

    const fetchAll = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);

        try {
            setLoading(true);
            setError('');
            const [trfRes, balRes, whRes, itRes] = await Promise.all([
                apiFetch(TRANSFERS_URL),
                apiFetch(BALANCES_URL),
                apiFetch(WAREHOUSES_URL),
                apiFetch(ITEMS_URL),
            ]);

            if (!trfRes.ok || !balRes.ok || !whRes.ok || !itRes.ok) {
                throw new Error('Transfer verileri alınırken sunucu hatası oluştu.');
            }

            const [trfData, balData, whData, itData] = await Promise.all([
                trfRes.json(), balRes.json(), whRes.json(), itRes.json(),
            ]);

            setTransfers(trfData);
            setBalances(balData);
            setWarehouses(whData);
            setItems(itData);
            if (initialEditDocNo) {
                const target = trfData.find((t) => t.documentNo === initialEditDocNo);
                if (target) {
                    setSelectedDocNo(target.documentNo);
                    openEditModal(target);
                    onClearPendingEdit?.();
                }
            }
            setLoading(false);
        } catch (err) {
            if (retryAttempt < 4) {
                retryTimerRef.current = setTimeout(() => fetchAll(retryAttempt + 1), 1500);
            } else {
                setError('Backend sunucusuna bağlanılamadı: ' + err.message);
                setLoading(false);
            }
        }
    };

    const fetchAllRef = useRef(fetchAll);
    useEffect(() => {
        fetchAllRef.current = fetchAll;
    });

    useEffect(() => {
        fetchAllRef.current();
        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, []);

    const matchText = (val, filterVal) =>
        String(val ?? '').toLocaleLowerCase('tr-TR').includes(filterVal.trim().toLocaleLowerCase('tr-TR'));

    const handleFilterChange = (field, value) => {
        setFilters((prev) => ({ ...prev, [field]: value }));
        setPage(1);
    };

    const filteredTransfers = transfers.filter((t) => {
        const dateText = String(t.movementDate || '').slice(0, 10);
        const fromText = `${t.fromWarehouseCode} - ${t.fromWarehouseName}`;
        const toText = `${t.toWarehouseCode} - ${t.toWarehouseName}`;
        const itemText = `${t.itemCode} - ${t.itemName}`;
        const sourceText = SOURCE_LABELS[t.sourceType] || String(t.sourceType);

        return (
            matchText(t.documentNo, filters.documentNo) &&
            matchText(dateText, filters.date) &&
            matchText(fromText, filters.fromWarehouse) &&
            matchText(toText, filters.toWarehouse) &&
            matchText(itemText, filters.item) &&
            matchText(t.quantity, filters.quantity) &&
            matchText(sourceText, filters.source) &&
            matchText(t.description || '-', filters.description)
        );
    });

    const sortedTransfers = sortRows(filteredTransfers, sortConfig, (row, key) => {
        if (key === 'fromWarehouse') return `${row.fromWarehouseCode} - ${row.fromWarehouseName}`;
        if (key === 'toWarehouse') return `${row.toWarehouseCode} - ${row.toWarehouseName}`;
        if (key === 'item') return `${row.itemCode} - ${row.itemName}`;
        if (key === 'sourceType') return SOURCE_LABELS[row.sourceType] || String(row.sourceType);
        return row[key];
    });

    const { pagedRows, safePage, totalPages, totalCount, safeSize } = paginateRows(sortedTransfers, page, pageSize);

    const hasActiveFilter = Object.values(filters).some((v) => v.trim() !== '');
    const clearFilters = () => {
        setFilters({ documentNo: '', date: '', fromWarehouse: '', toWarehouse: '', item: '', quantity: '', source: '', description: '' });
        setPage(1);
    };

    const handleRowContextMenu = (e, trf) => {
        e.preventDefault();
        setSelectedDocNo(trf.documentNo);
        setError('');
        setContextMenu({ x: e.clientX, y: e.clientY, trf });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setModalError('');

        const payload = {
            documentNo: formData.documentNo.trim(),
            movementDate: new Date(formData.movementDate).toISOString(),
            fromWarehouseId: Number(formData.fromWarehouseId),
            toWarehouseId: Number(formData.toWarehouseId),
            itemId: Number(formData.itemId),
            quantity: Number(formData.quantity),
            unitPrice: Number(formData.unitPrice) || 0,
            description: formData.description.trim() || null,
            sourceType: Number(formData.sourceType),
            externalReferenceId: formData.externalReferenceId.trim() || null,
        };

        try {
            const isEdit = editingDocNo !== null;
            const url = isEdit ? `${TRANSFER_POST_URL}/${encodeURIComponent(editingDocNo)}` : TRANSFER_POST_URL;
            const method = isEdit ? 'PUT' : 'POST';

            const response = await apiFetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                const msg = await response.text();
                throw new Error(msg || 'Transfer işlemi gerçekleştirilemedi.');
            }

            setIsModalOpen(false);
            await fetchAll();
        } catch (err) {
            setModalError(err.message);
        }
    };

    const getBalance = (whId, itId) => {
        const found = balances.find((b) => b.warehouseId === Number(whId) && b.itemId === Number(itId));
        return found ? found.currentStock : 0;
    };

    const selectedItemObj = items.find((i) => i.id === Number(formData.itemId));
    const visibleTransferColumns = transferLayout.visibleColumns
        .map((key) => TRANSFER_COLUMNS.find((column) => column.key === key))
        .filter(Boolean);
    const tableRows = transferGrouping.groupKeys.length > 0 ? sortedTransfers : pagedRows;
    const totalColumnWidth = visibleTransferColumns.reduce((sum, column) => sum + (columnWidths[column.key] ?? 140), 0);
    const resizeColumn = (event, key) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = columnWidths[key] ?? 140;
        const handleMove = (moveEvent) => setColumnWidths((current) => ({ ...current, [key]: Math.max(70, startWidth + moveEvent.clientX - startX) }));
        const handleUp = () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
    };

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                    Depo Transfer İşlemleri
                    <ExcelExportButton
                        permissionModule="warehouse-transfers"
                        rows={sortedTransfers}
                        columnWidths={columnWidths}
                        fileName="Depo_Transferleri"
                        sheetName="Transferler"
                        columns={visibleTransferColumns.map((column) => ({ key: column.key, header: column.label, value: column.cell }))}
                    />
                    <ColumnVisibilityMenu columns={TRANSFER_COLUMNS} hiddenColumns={transferLayout.hiddenColumns} setHiddenColumns={transferLayout.setHiddenColumns} draggedColumn={transferLayout.draggedColumn} setDraggedColumn={transferLayout.setDraggedColumn} />
                </h2>
                <div style={{ fontSize: '13px', color: '#64748b' }}>
                    Filtrelenen: <strong>{totalCount}</strong> / Toplam: <strong>{transfers.length}</strong>
                    {hasActiveFilter && (
                        <button onClick={clearFilters} style={{ marginLeft: '10px', padding: '4px 10px', fontSize: '12px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer' }}>
                            Filtreleri Temizle
                        </button>
                    )}
                </div>
            </div>

            {error && (
                <div style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '8px' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <p style={{ color: '#475569' }}>Transfer kayıtları yükleniyor...</p>
            ) : (
                <>
                    <ColumnGroupingBar columns={TRANSFER_COLUMNS} groupKeys={transferGrouping.groupKeys} setGroupKeys={transferGrouping.setGroupKeys} permissionModule="warehouse-transfers" />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: `${totalColumnWidth}px`, minWidth: `${totalColumnWidth}px`, tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                            <colgroup>
                                {visibleTransferColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? 140}px` }} />)}
                            </colgroup>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {visibleTransferColumns.map((column) => (
                                        <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig}
                                            onSort={(key, event) => setSortConfig((previous) => toggleSort(previous, key, event.shiftKey))}
                                            onResizeStart={(event) => resizeColumn(event, column.key)}
                                            onColumnDragStart={transferLayout.setDraggedColumn} onColumnDrop={transferLayout.moveColumn}
                                            style={{ width: `${columnWidths[column.key] ?? 140}px` }} />
                                    ))}
                                </tr>
                                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                                    {visibleTransferColumns.map((column) => (
                                        <th key={column.key} style={{ padding: '6px' }}>
                                            <input style={filterInputStyle} placeholder={column.placeholder} value={filters[column.filterKey]} onChange={(event) => handleFilterChange(column.filterKey, event.target.value)} />
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {tableRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={Math.max(1, visibleTransferColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {transfers.length === 0
                                                ? `Henüz depo transferi yok. Alttaki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun transfer bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={tableRows}
                                        groupKeys={transferGrouping.groupKeys}
                                        columns={TRANSFER_COLUMNS}
                                        getGroupValue={(row, key) => TRANSFER_COLUMNS.find((column) => column.key === key)?.cell(row)}
                                        colSpan={visibleTransferColumns.length}
                                        renderRow={(t) => {
                                        const isSelected = t.documentNo === selectedDocNo;
                                        return (
                                            <tr
                                                key={t.documentNo}
                                                onClick={() => { setSelectedDocNo(t.documentNo); setError(''); }}
                                                onDoubleClick={() => openEditModal(t)}
                                                onContextMenu={(e) => handleRowContextMenu(e, t)}
                                                style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: isSelected ? '#dbeafe' : '#ffffff', cursor: 'pointer', userSelect: 'none' }}
                                            >
                                                {visibleTransferColumns.map((column) => (
                                                    <td key={column.key} style={{ padding: '10px', fontWeight: ['documentNo', 'quantity'].includes(column.key) ? '600' : 'normal', color: column.key === 'fromWarehouse' ? '#991b1b' : column.key === 'toWarehouse' ? '#166534' : undefined }}>
                                                        {column.cell(t)}
                                                    </td>
                                                ))}
                                            </tr>
                                        );
                                    }}
                                    />
                                )}
                            </tbody>
                        </table>
                    </div>

                    {transferGrouping.groupKeys.length === 0 && <PaginationBar
                        page={safePage}
                        totalPages={totalPages}
                        totalCount={totalCount}
                        pageSize={safeSize}
                        onPageChange={setPage}
                        onPageSizeChange={setPageSize}
                    />}
                </>
            )}

            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button disabled={!hasPermission('warehouse-transfers.create')} onClick={openAddModal} style={{ padding: '10px 20px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                    + Ekle ({shortcutMap.NEW_RECORD})
                </button>

                <button
                    onClick={() => openEditModal(selectedTransfer)}
                    disabled={!selectedTransfer || !hasPermission('warehouse-transfers.update')}
                    style={{ padding: '10px 20px', backgroundColor: selectedTransfer ? '#0f766e' : '#cbd5e1', color: selectedTransfer ? '#ffffff' : '#64748b', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: selectedTransfer ? 'pointer' : 'not-allowed' }}
                >
                    ✎ Düzenle ({shortcutMap.EDIT_RECORD})
                </button>

                <span style={{ fontSize: '12px', color: '#64748b', marginLeft: 'auto' }}>
                    Kısayollar: {shortcutMap.NEW_RECORD} (Yeni) • {shortcutMap.EDIT_RECORD} / Çift Tık / Sağ Tık (Düzenle) • {shortcutMap.SAVE_RECORD} (Kaydet) • {shortcutMap.CLOSE_MODAL} (Kapat)
                </span>
            </div>

            {contextMenu && (
                <div style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000, minWidth: '210px', overflow: 'hidden', textAlign: 'left' }}>
                    <button disabled={!hasPermission('warehouse-transfers.update')} onClick={() => openEditModal(contextMenu.trf)} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '14px' }}>
                        ✎ Düzenle ({contextMenu.trf.documentNo}) - {shortcutMap.EDIT_RECORD}
                    </button>
                    <button disabled={!hasPermission('warehouse-transfers.create')} onClick={openAddModal} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', cursor: 'pointer', fontSize: '14px' }}>
                        + Yeni Transfer ({shortcutMap.NEW_RECORD})
                    </button>
                </div>
            )}

            {isModalOpen && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
                    <div style={{ width: 'min(540px, 94vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', textAlign: 'left', maxHeight: '92vh', overflowY: 'auto' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '14px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                            {editingDocNo !== null ? `Transfer Düzenle (${editingDocNo})` : 'Yeni Depo Transferi'}
                        </h2>

                        {modalError && (
                            <div style={{ padding: '10px', marginBottom: '12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px', fontSize: '13px', fontWeight: '600' }}>
                                {modalError}
                            </div>
                        )}

                        <form ref={formRef} onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Transfer Tarihi *</label>
                                    <input type="date" autoFocus value={formData.movementDate} onChange={(e) => setFormData({ ...formData, movementDate: e.target.value })} required style={inputStyle} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Transfer No</label>
                                    <input type="text" placeholder="Otomatik (TRF-...)" disabled={editingDocNo !== null} value={formData.documentNo} onChange={(e) => setFormData({ ...formData, documentNo: e.target.value })} style={inputStyle} />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Kaynak Depo (Çıkacak) *</label>
                                    <select value={formData.fromWarehouseId} onChange={(e) => setFormData({ ...formData, fromWarehouseId: e.target.value })} required style={inputStyle}>
                                        {activeWarehouses.map((w) => (
                                            <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Hedef Depo (Girecek) *</label>
                                    <select value={formData.toWarehouseId} onChange={(e) => setFormData({ ...formData, toWarehouseId: e.target.value })} required style={inputStyle}>
                                        {activeWarehouses.map((w) => (
                                            <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Transfer Edilecek Malzeme *</label>
                                <select value={formData.itemId} onChange={(e) => setFormData({ ...formData, itemId: e.target.value })} required style={inputStyle}>
                                    {activeItems.map((i) => (
                                        <option key={i.id} value={i.id}>{i.code} - {i.name} ({i.unit})</option>
                                    ))}
                                </select>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '6px', fontSize: '13px', color: '#0369a1' }}>
                                <span>Kaynak Stok: <strong>{getBalance(formData.fromWarehouseId, formData.itemId)} {selectedItemObj?.unit || ''}</strong></span>
                                <span>Hedef Stok: <strong>{getBalance(formData.toWarehouseId, formData.itemId)} {selectedItemObj?.unit || ''}</strong></span>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Transfer Miktarı *</label>
                                    <input type="number" step="0.01" min="0.01" placeholder="Örn: 5" value={formData.quantity} onChange={(e) => setFormData({ ...formData, quantity: e.target.value })} required style={inputStyle} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Veri Kaynağı (Parametrik)</label>
                                    <select value={formData.sourceType} onChange={(e) => setFormData({ ...formData, sourceType: e.target.value })} style={inputStyle}>
                                        <option value={1}>Manuel (Arayüz)</option>
                                        <option value={2}>Excel / CSV</option>
                                        <option value={3}>Dış ERP Veritabanı</option>
                                        <option value={4}>Dış API</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Açıklama</label>
                                <input type="text" placeholder="Örn: Şantiye sevkiyatı" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} style={inputStyle} />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                                <button type="button" onClick={() => setIsModalOpen(false)} style={{ padding: '9px 18px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                                    İptal ({shortcutMap.CLOSE_MODAL})
                                </button>
                                <button type="submit" style={{ padding: '9px 22px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                                    Tamam ({shortcutMap.SAVE_RECORD})
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default WarehouseTransfersPage;
