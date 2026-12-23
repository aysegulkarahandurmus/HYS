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

const MOVEMENTS_URL = 'https://localhost:7027/api/itemmovements';
const BALANCES_URL = 'https://localhost:7027/api/itemmovements/balances';
const WAREHOUSES_URL = 'https://localhost:7027/api/warehouses';
const ITEMS_URL = 'https://localhost:7027/api/items';

const SOURCE_LABELS = {
    1: 'Manuel (Arayüz)',
    2: 'Excel / CSV',
    3: 'Dış ERP Veritabanı',
    4: 'Dış API',
    5: 'Yapay Zekâ',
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

const MOVEMENT_COLUMNS = [
    { key: 'id', label: 'ID', filterKey: 'id', placeholder: 'Ara', cell: (m) => m.id },
    { key: 'documentNo', label: 'Fiş No', filterKey: 'documentNo', placeholder: 'İçerir...', cell: (m) => m.documentNo },
    { key: 'movementDate', label: 'Tarih', filterKey: 'date', placeholder: 'YYYY-AA-GG', cell: (m) => String(m.movementDate || '').slice(0, 10) },
    { key: 'movementType', label: 'Tür', filterKey: 'type', placeholder: 'Giriş/Çıkış', cell: (m) => m.movementType === 1 ? '+ Giriş' : '- Çıkış' },
    { key: 'warehouse', label: 'Depo', filterKey: 'warehouse', placeholder: 'İçerir...', cell: (m) => `${m.warehouseCode} - ${m.warehouseName}` },
    { key: 'item', label: 'Malzeme', filterKey: 'item', placeholder: 'İçerir...', cell: (m) => `${m.itemCode} - ${m.itemName}` },
    { key: 'quantity', label: 'Miktar', filterKey: 'quantity', placeholder: 'Ara', cell: (m) => `${m.quantity} ${m.itemUnit}` },
    { key: 'unitPrice', label: 'Birim Fiyat', filterKey: 'unitPrice', placeholder: 'Ara', cell: (m) => Number(m.unitPrice).toFixed(2) },
    { key: 'totalAmount', label: 'Tutar', cell: (m) => Number(m.totalAmount).toFixed(2) },
    { key: 'sourceType', label: 'Kaynak', filterKey: 'source', placeholder: 'İçerir...', cell: (m) => SOURCE_LABELS[m.sourceType] || m.sourceType },
    { key: 'description', label: 'Açıklama', filterKey: 'description', placeholder: 'İçerir...', cell: (m) => m.description || '-' },
];

const BALANCE_COLUMNS = [
    { key: 'warehouse', label: 'Depo', filterKey: 'warehouse', placeholder: 'İçerir...', cell: (b) => `${b.warehouseCode} - ${b.warehouseName}` },
    { key: 'item', label: 'Malzeme', filterKey: 'item', placeholder: 'İçerir...', cell: (b) => `${b.itemCode} - ${b.itemName}` },
    { key: 'itemUnit', label: 'Birim', filterKey: 'unit', placeholder: 'Birim...', cell: (b) => b.itemUnit },
    { key: 'totalIn', label: 'Toplam Giriş', cell: (b) => `+${b.totalIn}` },
    { key: 'totalOut', label: 'Toplam Çıkış', cell: (b) => `-${b.totalOut}` },
    { key: 'currentStock', label: 'Mevcut Stok', cell: (b) => b.currentStock },
    { key: 'minimumStockLevel', label: 'Kritik Sınır', cell: (b) => b.minimumStockLevel },
    { key: 'status', label: 'Durum', filterKey: 'status', placeholder: 'Kritik/Normal', cell: (b) => b.isBelowMinimum ? 'Kritik Stok' : 'Normal' },
];
const MOVEMENT_COLUMN_KEYS = MOVEMENT_COLUMNS.map((column) => column.key);
const BALANCE_COLUMN_KEYS = BALANCE_COLUMNS.map((column) => column.key);

function ItemMovementsPage({ shortcutMap, isShortcutModalOpen, initialEditMovementId, onClearPendingEdit }) {
    const [viewMode, setViewMode] = useState('movements');
    const [movements, setMovements] = useState([]);
    const [balances, setBalances] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [items, setItems] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [modalError, setModalError] = useState('');
    const [selectedId, setSelectedId] = useState(null);

    // Sıralama & Sayfalama (Hareketler ve Bakiyeler için ayrı ayrı)
    const [movSort, setMovSort] = useState({ key: null, direction: 'asc' });
    const [movPage, setMovPage] = useState(1);
    const [movPageSize, setMovPageSize] = useState(10);
    const movementLayout = useColumnLayout('item-movements', MOVEMENT_COLUMN_KEYS);
    const movementGrouping = useTableGrouping('item-movements', MOVEMENT_COLUMN_KEYS);
    const [movementColumnWidths, setMovementColumnWidths] = useTablePreferences('item-movements', {
        id: 65, documentNo: 130, movementDate: 115, movementType: 110, warehouse: 190,
        item: 190, quantity: 110, unitPrice: 115, totalAmount: 110, sourceType: 150, description: 190,
    });

    const [balSort, setBalSort] = useState({ key: null, direction: 'asc' });
    const [balPage, setBalPage] = useState(1);
    const [balPageSize, setBalPageSize] = useState(10);
    const balanceLayout = useColumnLayout('stock-balances', BALANCE_COLUMN_KEYS);
    const balanceGrouping = useTableGrouping('stock-balances', BALANCE_COLUMN_KEYS);
    const [balanceColumnWidths, setBalanceColumnWidths] = useTablePreferences('stock-balances', {
        warehouse: 190, item: 190, itemUnit: 90, totalIn: 120, totalOut: 120,
        currentStock: 130, minimumStockLevel: 120, status: 130,
    });

    const [movFilters, setMovFilters] = useState({
        id: '', documentNo: '', date: '', type: '', warehouse: '',
        item: '', quantity: '', unitPrice: '', source: '', description: '',
    });

    const [balFilters, setBalFilters] = useState({
        warehouse: '', item: '', unit: '', status: '',
    });

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState({
        documentNo: '', movementDate: todayStr(), movementType: 1,
        warehouseId: '', itemId: '', quantity: '', unitPrice: 0,
        description: '', sourceType: 1, externalReferenceId: '',
    });

    const [contextMenu, setContextMenu] = useState(null);
    const retryTimerRef = useRef(null);
    const formRef = useRef(null);

    const activeWarehouses = warehouses.filter((w) => w.isActive);
    const activeItems = items.filter((i) => i.isActive);
    const selectedMovement = movements.find((m) => m.id === selectedId);

    const activeWarehousesRef = useRef(activeWarehouses);
    const activeItemsRef = useRef(activeItems);
    useEffect(() => {
        activeWarehousesRef.current = activeWarehouses;
        activeItemsRef.current = activeItems;
    }, [activeWarehouses, activeItems]);

    const openAddModal = useCallback(() => {
        if (!hasPermission('stock-movements.create')) return;
        setError('');
        setModalError('');
        if (activeWarehousesRef.current.length === 0 || activeItemsRef.current.length === 0) {
            setError('Stok hareketi girmek için önce en az 1 aktif Depo ve 1 aktif Malzeme Kartı tanımlamalısın.');
            return;
        }
        setEditingId(null);
        setFormData({
            documentNo: '', movementDate: todayStr(), movementType: 1,
            warehouseId: activeWarehousesRef.current[0].id, itemId: activeItemsRef.current[0].id,
            quantity: '', unitPrice: 0, description: '', sourceType: 1, externalReferenceId: '',
        });
        setIsModalOpen(true);
    }, []);

    const openEditModal = (mov) => {
        if (!mov || !hasPermission('stock-movements.update')) return;
        setError('');
        setModalError('');
        setEditingId(mov.id);
        setFormData({
            documentNo: mov.documentNo || '',
            movementDate: String(mov.movementDate || '').slice(0, 10) || todayStr(),
            movementType: mov.movementType || 1,
            warehouseId: mov.warehouseId,
            itemId: mov.itemId,
            quantity: mov.quantity,
            unitPrice: mov.unitPrice ?? 0,
            description: mov.description || '',
            sourceType: mov.sourceType || 1,
            externalReferenceId: mov.externalReferenceId || '',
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
                if (!isModalOpen && viewMode === 'movements') {
                    e.preventDefault();
                    if (selectedMovement) {
                        openEditModal(selectedMovement);
                    } else {
                        setError('Düzenlemek için önce tablodan bir hareket satırına tıklayıp seçin.');
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isModalOpen, isShortcutModalOpen, selectedMovement, contextMenu, shortcutMap, viewMode, activeWarehouses.length, activeItems.length, openAddModal]);

    const fetchAll = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);

        try {
            setLoading(true);
            setError('');
            const [movRes, balRes, whRes, itRes] = await Promise.all([
                apiFetch(MOVEMENTS_URL),
                apiFetch(BALANCES_URL),
                apiFetch(WAREHOUSES_URL),
                apiFetch(ITEMS_URL),
            ]);

            if (!movRes.ok || !balRes.ok || !whRes.ok || !itRes.ok) {
                throw new Error('Stok verileri alınırken sunucu hatası oluştu.');
            }

            const [movData, balData, whData, itData] = await Promise.all([
                movRes.json(), balRes.json(), whRes.json(), itRes.json(),
            ]);

            setMovements(movData);
            setBalances(balData);
            setWarehouses(whData);
            setItems(itData);
            if (initialEditMovementId) {
                const target = movData.find((m) => m.id === initialEditMovementId);
                if (target) {
                    setViewMode('movements');
                    setSelectedId(target.id);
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

    const handleMovFilter = (field, value) => {
        setMovFilters((prev) => ({ ...prev, [field]: value }));
        setMovPage(1);
    };

    const handleBalFilter = (field, value) => {
        setBalFilters((prev) => ({ ...prev, [field]: value }));
        setBalPage(1);
    };

    const filteredMovements = movements.filter((m) => {
        const typeText = m.movementType === 1 ? 'Giriş' : 'Çıkış';
        const dateText = String(m.movementDate || '').slice(0, 10);
        const warehouseText = `${m.warehouseCode} - ${m.warehouseName}`;
        const itemText = `${m.itemCode} - ${m.itemName}`;
        const sourceText = SOURCE_LABELS[m.sourceType] || String(m.sourceType);

        return (
            matchText(m.id, movFilters.id) &&
            matchText(m.documentNo, movFilters.documentNo) &&
            matchText(dateText, movFilters.date) &&
            matchText(typeText, movFilters.type) &&
            matchText(warehouseText, movFilters.warehouse) &&
            matchText(itemText, movFilters.item) &&
            matchText(m.quantity, movFilters.quantity) &&
            matchText(m.unitPrice, movFilters.unitPrice) &&
            matchText(sourceText, movFilters.source) &&
            matchText(m.description || '-', movFilters.description)
        );
    });

    const sortedMovements = sortRows(filteredMovements, movSort, (row, key) => {
        if (key === 'movementType') return row.movementType === 1 ? 'Giriş' : 'Çıkış';
        if (key === 'warehouse') return `${row.warehouseCode} - ${row.warehouseName}`;
        if (key === 'item') return `${row.itemCode} - ${row.itemName}`;
        if (key === 'sourceType') return SOURCE_LABELS[row.sourceType] || String(row.sourceType);
        return row[key];
    });

    const movPaging = paginateRows(sortedMovements, movPage, movPageSize);

    const filteredBalances = balances.filter((b) => {
        const warehouseText = `${b.warehouseCode} - ${b.warehouseName}`;
        const itemText = `${b.itemCode} - ${b.itemName}`;
        const statusText = b.isBelowMinimum ? 'Kritik Stok' : 'Normal';

        return (
            matchText(warehouseText, balFilters.warehouse) &&
            matchText(itemText, balFilters.item) &&
            matchText(b.itemUnit, balFilters.unit) &&
            matchText(statusText, balFilters.status)
        );
    });

    const sortedBalances = sortRows(filteredBalances, balSort, (row, key) => {
        if (key === 'warehouse') return `${row.warehouseCode} - ${row.warehouseName}`;
        if (key === 'item') return `${row.itemCode} - ${row.itemName}`;
        if (key === 'status') return row.isBelowMinimum ? 'Kritik Stok' : 'Normal';
        return row[key];
    });

    const balPaging = paginateRows(sortedBalances, balPage, balPageSize);

    const handleRowContextMenu = (e, mov) => {
        e.preventDefault();
        setSelectedId(mov.id);
        setError('');
        setContextMenu({ x: e.clientX, y: e.clientY, mov });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setModalError('');

        const payload = {
            documentNo: formData.documentNo.trim(),
            movementDate: new Date(formData.movementDate).toISOString(),
            movementType: Number(formData.movementType),
            warehouseId: Number(formData.warehouseId),
            itemId: Number(formData.itemId),
            quantity: Number(formData.quantity),
            unitPrice: Number(formData.unitPrice) || 0,
            description: formData.description.trim() || null,
            sourceType: Number(formData.sourceType),
            externalReferenceId: formData.externalReferenceId.trim() || null,
        };

        try {
            const isEdit = editingId !== null;
            const url = isEdit ? `${MOVEMENTS_URL}/${editingId}` : MOVEMENTS_URL;
            const method = isEdit ? 'PUT' : 'POST';

            const response = await apiFetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                const msg = await response.text();
                throw new Error(msg || 'Stok hareketi kaydedilemedi.');
            }

            setIsModalOpen(false);
            await fetchAll();
        } catch (err) {
            setModalError(err.message);
        }
    };

    const selectedBalanceInfo = balances.find(
        (b) => b.warehouseId === Number(formData.warehouseId) && b.itemId === Number(formData.itemId)
    );
    const selectedItemObj = items.find((i) => i.id === Number(formData.itemId));
    const visibleMovementColumns = movementLayout.visibleColumns
        .map((key) => MOVEMENT_COLUMNS.find((column) => column.key === key))
        .filter(Boolean);
    const visibleBalanceColumns = balanceLayout.visibleColumns
        .map((key) => BALANCE_COLUMNS.find((column) => column.key === key))
        .filter(Boolean);
    const movementTableRows = movementGrouping.groupKeys.length > 0 ? sortedMovements : movPaging.pagedRows;
    const balanceTableRows = balanceGrouping.groupKeys.length > 0 ? sortedBalances : balPaging.pagedRows;
    const totalMovementWidth = visibleMovementColumns.reduce((sum, column) => sum + (movementColumnWidths[column.key] ?? 120), 0);
    const totalBalanceWidth = visibleBalanceColumns.reduce((sum, column) => sum + (balanceColumnWidths[column.key] ?? 120), 0);
    const activeExportColumns = viewMode === 'movements' ? visibleMovementColumns : visibleBalanceColumns;
    const activeExportWidths = viewMode === 'movements' ? movementColumnWidths : balanceColumnWidths;
    const resizeColumn = (event, key, widths, setWidths) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = widths[key] ?? 120;
        const handleMove = (moveEvent) => setWidths((current) => ({ ...current, [key]: Math.max(70, startWidth + moveEvent.clientX - startX) }));
        const handleUp = () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
    };

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '20px' }}>Stok Hareketleri & Canlı Bakiye</h2>

                    <div style={{ display: 'flex', gap: '6px', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
                        <button
                            type="button"
                            onClick={() => setViewMode('movements')}
                            style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', fontWeight: '600', fontSize: '13px', cursor: 'pointer', backgroundColor: viewMode === 'movements' ? '#2563eb' : 'transparent', color: viewMode === 'movements' ? '#ffffff' : '#475569' }}
                        >
                            🔄 Hareket Fişleri ({movements.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('balances')}
                            style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', fontWeight: '600', fontSize: '13px', cursor: 'pointer', backgroundColor: viewMode === 'balances' ? '#0f766e' : 'transparent', color: viewMode === 'balances' ? '#ffffff' : '#475569' }}
                        >
                            📊 Canlı Stok Bakiyesi ({balances.length})
                        </button>
                        {viewMode === 'movements' ? (
                            <ColumnVisibilityMenu
                                columns={MOVEMENT_COLUMNS}
                                hiddenColumns={movementLayout.hiddenColumns}
                                setHiddenColumns={movementLayout.setHiddenColumns}
                                draggedColumn={movementLayout.draggedColumn}
                                setDraggedColumn={movementLayout.setDraggedColumn}
                            />
                        ) : (
                            <ColumnVisibilityMenu
                                columns={BALANCE_COLUMNS}
                                hiddenColumns={balanceLayout.hiddenColumns}
                                setHiddenColumns={balanceLayout.setHiddenColumns}
                                draggedColumn={balanceLayout.draggedColumn}
                                setDraggedColumn={balanceLayout.setDraggedColumn}
                            />
                        )}
                    </div>
                </div>

                <ExcelExportButton
                    permissionModule="stock-movements"
                    rows={viewMode === 'movements' ? sortedMovements : sortedBalances}
                    columnWidths={activeExportWidths}
                    fileName={viewMode === 'movements' ? 'Stok_Hareketleri' : 'Canli_Stok_Bakiyesi'}
                    sheetName={viewMode === 'movements' ? 'Hareketler' : 'Bakiyeler'}
                    columns={activeExportColumns.map((column) => ({
                        key: column.key,
                        header: column.label,
                        value: column.cell,
                    }))}
                />

                <div style={{ fontSize: '13px', color: '#64748b' }}>
                    {viewMode === 'movements' ? (
                        <span>Filtrelenen: <strong>{movPaging.totalCount}</strong> / Toplam: <strong>{movements.length}</strong></span>
                    ) : (
                        <span>Filtrelenen: <strong>{balPaging.totalCount}</strong> / Toplam: <strong>{balances.length}</strong></span>
                    )}
                </div>
            </div>

            {error && (
                <div style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '8px' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <p style={{ color: '#475569' }}>Stok verileri yükleniyor...</p>
            ) : viewMode === 'movements' ? (
                <>
                    <ColumnGroupingBar columns={MOVEMENT_COLUMNS} groupKeys={movementGrouping.groupKeys} setGroupKeys={movementGrouping.setGroupKeys} permissionModule="stock-movements" />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: `${totalMovementWidth}px`, minWidth: `${totalMovementWidth}px`, tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                            <colgroup>
                                {visibleMovementColumns.map((column) => <col key={column.key} style={{ width: `${movementColumnWidths[column.key] ?? 120}px` }} />)}
                            </colgroup>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {visibleMovementColumns.map((column) => (
                                        <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={movSort}
                                            onSort={(key, event) => setMovSort((previous) => toggleSort(previous, key, event.shiftKey))}
                                            onResizeStart={(event) => resizeColumn(event, column.key, movementColumnWidths, setMovementColumnWidths)}
                                            onColumnDragStart={movementLayout.setDraggedColumn} onColumnDrop={movementLayout.moveColumn}
                                            style={{ width: `${movementColumnWidths[column.key] ?? 120}px` }} />
                                    ))}
                                </tr>
                                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                                    {visibleMovementColumns.map((column) => (
                                        <th key={column.key} style={{ padding: '5px' }}>
                                            {column.filterKey ? <input style={filterInputStyle} placeholder={column.placeholder} value={movFilters[column.filterKey]} onChange={(event) => handleMovFilter(column.filterKey, event.target.value)} /> : null}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {movementTableRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={Math.max(1, visibleMovementColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {movements.length === 0
                                                ? `Henüz stok hareketi yok. Alttaki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun hareket bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={movementTableRows}
                                        groupKeys={movementGrouping.groupKeys}
                                        columns={MOVEMENT_COLUMNS}
                                        getGroupValue={(row, key) => MOVEMENT_COLUMNS.find((column) => column.key === key)?.cell(row)}
                                        colSpan={visibleMovementColumns.length}
                                        renderRow={(m) => {
                                        const isSelected = m.id === selectedId;
                                        const isIn = m.movementType === 1;
                                        return (
                                            <tr
                                                key={m.id}
                                                onClick={() => { setSelectedId(m.id); setError(''); }}
                                                onDoubleClick={() => openEditModal(m)}
                                                onContextMenu={(e) => handleRowContextMenu(e, m)}
                                                style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: isSelected ? '#dbeafe' : '#ffffff', cursor: 'pointer', userSelect: 'none' }}
                                            >
                                                {visibleMovementColumns.map((column) => (
                                                    <td key={column.key} style={{ padding: '9px', fontWeight: ['documentNo', 'quantity'].includes(column.key) ? '600' : 'normal' }}>
                                                        {column.key === 'movementType' ? (
                                                            <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', backgroundColor: isIn ? '#dcfce7' : '#fee2e2', color: isIn ? '#166534' : '#991b1b' }}>{column.cell(m)}</span>
                                                        ) : column.cell(m)}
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

                    {movementGrouping.groupKeys.length === 0 && <PaginationBar
                        page={movPaging.safePage}
                        totalPages={movPaging.totalPages}
                        totalCount={movPaging.totalCount}
                        pageSize={movPaging.safeSize}
                        onPageChange={setMovPage}
                        onPageSizeChange={setMovPageSize}
                    />}
                </>
            ) : (
                <>
                    <ColumnGroupingBar columns={BALANCE_COLUMNS} groupKeys={balanceGrouping.groupKeys} setGroupKeys={balanceGrouping.setGroupKeys} permissionModule="stock-movements" />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: `${totalBalanceWidth}px`, minWidth: `${totalBalanceWidth}px`, tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                            <colgroup>
                                {visibleBalanceColumns.map((column) => <col key={column.key} style={{ width: `${balanceColumnWidths[column.key] ?? 120}px` }} />)}
                            </colgroup>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {visibleBalanceColumns.map((column) => (
                                        <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={balSort}
                                            onSort={(key, event) => setBalSort((previous) => toggleSort(previous, key, event.shiftKey))}
                                            onResizeStart={(event) => resizeColumn(event, column.key, balanceColumnWidths, setBalanceColumnWidths)}
                                            onColumnDragStart={balanceLayout.setDraggedColumn} onColumnDrop={balanceLayout.moveColumn}
                                            style={{ width: `${balanceColumnWidths[column.key] ?? 120}px` }} />
                                    ))}
                                </tr>
                                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                                    {visibleBalanceColumns.map((column) => (
                                        <th key={column.key} style={{ padding: '6px' }}>
                                            {column.filterKey ? <input style={filterInputStyle} placeholder={column.placeholder} value={balFilters[column.filterKey]} onChange={(event) => handleBalFilter(column.filterKey, event.target.value)} /> : null}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {balanceTableRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={Math.max(1, visibleBalanceColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            Henüz stok bakiyesi oluşmadı. Önce bir stok giriş hareketi ekle.
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={balanceTableRows}
                                        groupKeys={balanceGrouping.groupKeys}
                                        columns={BALANCE_COLUMNS}
                                        getGroupValue={(row, key) => BALANCE_COLUMNS.find((column) => column.key === key)?.cell(row)}
                                        colSpan={visibleBalanceColumns.length}
                                        renderRow={(b) => (
                                        <tr key={`${b.warehouseId}-${b.itemId}`} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: b.isBelowMinimum ? '#fffbeb' : '#ffffff' }}>
                                            {visibleBalanceColumns.map((column) => (
                                                <td key={column.key} style={{ padding: '10px', fontWeight: ['warehouse', 'currentStock'].includes(column.key) ? '700' : 'normal', fontSize: column.key === 'currentStock' ? '15px' : undefined, color: column.key === 'totalIn' ? '#166534' : column.key === 'totalOut' ? '#991b1b' : column.key === 'minimumStockLevel' ? '#64748b' : undefined }}>
                                                    {column.key === 'status' ? <span style={{ padding: '3px 9px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', backgroundColor: b.isBelowMinimum ? '#fee2e2' : '#dcfce7', color: b.isBelowMinimum ? '#991b1b' : '#166534' }}> {b.isBelowMinimum ? '⚠ ' : ''}{column.cell(b)}</span> : column.cell(b)}
                                                </td>
                                            ))}
                                        </tr>
                                    )}
                                    />
                                )}
                            </tbody>
                        </table>
                    </div>

                    {balanceGrouping.groupKeys.length === 0 && <PaginationBar
                        page={balPaging.safePage}
                        totalPages={balPaging.totalPages}
                        totalCount={balPaging.totalCount}
                        pageSize={balPaging.safeSize}
                        onPageChange={setBalPage}
                        onPageSizeChange={setBalPageSize}
                    />}
                </>
            )}

            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button disabled={!hasPermission('stock-movements.create')} onClick={openAddModal} style={{ padding: '10px 20px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                    + Ekle ({shortcutMap.NEW_RECORD})
                </button>

                {viewMode === 'movements' && (
                    <button
                        onClick={() => openEditModal(selectedMovement)}
                        disabled={!selectedMovement || !hasPermission('stock-movements.update')}
                        style={{ padding: '10px 20px', backgroundColor: selectedMovement ? '#0f766e' : '#cbd5e1', color: selectedMovement ? '#ffffff' : '#64748b', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: selectedMovement ? 'pointer' : 'not-allowed' }}
                    >
                        ✎ Düzenle ({shortcutMap.EDIT_RECORD})
                    </button>
                )}

                <span style={{ fontSize: '12px', color: '#64748b', marginLeft: 'auto' }}>
                    Kısayollar: {shortcutMap.NEW_RECORD} (Yeni) • {shortcutMap.EDIT_RECORD} / Çift Tık / Sağ Tık (Düzenle) • {shortcutMap.SAVE_RECORD} (Kaydet) • {shortcutMap.CLOSE_MODAL} (Kapat)
                </span>
            </div>

            {contextMenu && (
                <div style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000, minWidth: '200px', overflow: 'hidden', textAlign: 'left' }}>
                    <button disabled={!hasPermission('stock-movements.update')} onClick={() => openEditModal(contextMenu.mov)} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '14px' }}>
                        ✎ Düzenle ({contextMenu.mov.documentNo}) - {shortcutMap.EDIT_RECORD}
                    </button>
                    <button disabled={!hasPermission('stock-movements.create')} onClick={openAddModal} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', cursor: 'pointer', fontSize: '14px' }}>
                        + Yeni Hareket Ekle ({shortcutMap.NEW_RECORD})
                    </button>
                </div>
            )}

            {isModalOpen && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
                    <div style={{ width: 'min(540px, 94vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', textAlign: 'left', maxHeight: '92vh', overflowY: 'auto' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '14px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                            {editingId !== null ? `Stok Hareketi Düzenle (ID: ${editingId})` : 'Yeni Stok Hareketi'}
                        </h2>

                        {modalError && (
                            <div style={{ padding: '10px', marginBottom: '12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px', fontSize: '13px', fontWeight: '600' }}>
                                {modalError}
                            </div>
                        )}

                        <form ref={formRef} onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>İşlem Türü *</label>
                                    <select autoFocus value={formData.movementType} onChange={(e) => setFormData({ ...formData, movementType: Number(e.target.value) })} style={inputStyle}>
                                        <option value={1}>+ Stok Girişi</option>
                                        <option value={2}>- Stok Çıkışı</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>İşlem Tarihi *</label>
                                    <input type="date" value={formData.movementDate} onChange={(e) => setFormData({ ...formData, movementDate: e.target.value })} required style={inputStyle} />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Depo *</label>
                                    <select value={formData.warehouseId} onChange={(e) => setFormData({ ...formData, warehouseId: e.target.value })} required style={inputStyle}>
                                        {activeWarehouses.map((w) => (
                                            <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Malzeme *</label>
                                    <select value={formData.itemId} onChange={(e) => setFormData({ ...formData, itemId: e.target.value })} required style={inputStyle}>
                                        {activeItems.map((i) => (
                                            <option key={i.id} value={i.id}>{i.code} - {i.name} ({i.unit})</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ padding: '8px 12px', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '6px', fontSize: '13px', color: '#0369a1' }}>
                                Seçili Depodaki Mevcut Stok:{' '}
                                <strong>{selectedBalanceInfo ? selectedBalanceInfo.currentStock : 0} {selectedItemObj?.unit || ''}</strong>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Miktar *</label>
                                    <input type="number" step="0.01" min="0.01" placeholder="Örn: 10" value={formData.quantity} onChange={(e) => setFormData({ ...formData, quantity: e.target.value })} required style={inputStyle} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Birim Fiyat</label>
                                    <input type="number" step="0.01" min="0" value={formData.unitPrice} onChange={(e) => setFormData({ ...formData, unitPrice: e.target.value })} style={inputStyle} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Fiş / Belge No</label>
                                    <input type="text" placeholder="Otomatik" value={formData.documentNo} onChange={(e) => setFormData({ ...formData, documentNo: e.target.value })} style={inputStyle} />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Veri Kaynağı (Parametrik)</label>
                                    <select value={formData.sourceType} onChange={(e) => setFormData({ ...formData, sourceType: e.target.value })} style={inputStyle}>
                                        <option value={1}>Manuel (Arayüz)</option>
                                        <option value={2}>Excel / CSV</option>
                                        <option value={3}>Dış ERP Veritabanı</option>
                                        <option value={4}>Dış API</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Dış Sistem Referans Kodu</label>
                                    <input type="text" value={formData.externalReferenceId} onChange={(e) => setFormData({ ...formData, externalReferenceId: e.target.value })} style={inputStyle} />
                                </div>
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Açıklama</label>
                                <input type="text" placeholder="Örn: Tedarikçi alımı / Şantiye çıkışı" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} style={inputStyle} />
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

export default ItemMovementsPage;
