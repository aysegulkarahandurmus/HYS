import { apiFetch } from '../apiClient';
import { Fragment, useEffect, useRef, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ExcelExportButton from '../components/ExcelExportButton';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import GroupedTableRows from '../components/GroupedTableRows';
import useTablePreferences from '../hooks/useTablePreferences';
import { hasPermission } from '../auth/permissionAccess';
import useTableGrouping from '../hooks/useTableGrouping';
const API_URL = 'https://localhost:7027/api/items';
const MOVEMENTS_BY_ITEM_URL = 'https://localhost:7027/api/itemmovements/by-item';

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

const emptyForm = {
    code: '',
    name: '',
    unit: 'Adet',
    category: 'Sarf Malzeme',
    minimumStockLevel: 0,
    sourceType: 1,
    externalReferenceId: '',
    isActive: true,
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

function ItemsPage({ shortcutMap, isShortcutModalOpen, onOpenMovement }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedId, setSelectedId] = useState(null);

    // Ana tablo sıralama & sayfalama
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [columnWidths, setColumnWidths] = useTablePreferences('items', {
        id: 70,
        code: 120,
        name: 200,
        unit: 90,
        category: 160,
        totalStock: 120,
        minimumStockLevel: 120,
        sourceType: 160,
        externalReferenceId: 150,
        isActive: 95,
    });
    const itemColumnKeys = [
        'id',
        'code',
        'name',
        'unit',
        'category',
        'totalStock',
        'minimumStockLevel',
        'sourceType',
        'externalReferenceId',
        'isActive',
    ];
    const itemGrouping = useTableGrouping('items', itemColumnKeys);
    const [columnOrder, setColumnOrder] = useState(() => {
        try {
            const saved = JSON.parse(
                localStorage.getItem('hys-column-order-items')
            );

            if (!Array.isArray(saved)) return itemColumnKeys;

            return [
                ...saved.filter((key) => itemColumnKeys.includes(key)),
                ...itemColumnKeys.filter((key) => !saved.includes(key)),
            ];
        } catch {
            return itemColumnKeys;
        }
    });
    const itemColumnLabels = {
        id: 'ID',
        code: 'Kod',
        name: 'Malzeme Adı',
        unit: 'Birim',
        category: 'Tür / Kategori',
        totalStock: 'Toplam Stok',
        minimumStockLevel: 'Kritik Sınır',
        sourceType: 'Kaynak',
        externalReferenceId: 'Dış Ref',
        isActive: 'Durum',
    };
    const itemFilterFields = {
        id: 'id',
        code: 'code',
        name: 'name',
        unit: 'unit',
        category: 'category',
        totalStock: 'totalStock',
        minimumStockLevel: 'minStock',
        sourceType: 'source',
        externalReferenceId: 'externalRef',
        isActive: 'status',
    };

    const itemFilterPlaceholders = {
        id: 'Ara',
        code: 'İçerir...',
        name: 'İçerir...',
        unit: 'İçerir...',
        category: 'İçerir...',
        totalStock: 'Ara...',
        minimumStockLevel: 'Ara...',
        sourceType: 'İçerir...',
        externalReferenceId: 'İçerir...',
        isActive: 'Aktif/Pasif',
    };
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try {
            const saved = JSON.parse(
                localStorage.getItem('hys-hidden-columns-items')
            );

            return Array.isArray(saved)
                ? saved.filter((key) => itemColumnKeys.includes(key))
                : [];
        } catch {
            return [];
        }
    });

    const [draggedColumn, setDraggedColumn] = useState(null);
    const [columnPopupOffset, setColumnPopupOffset] = useState({ x: 0, y: 0 });
    const popupDragStart = useRef(null);
    const columnsMenuRef = useRef(null);

    useEffect(() => {
        localStorage.setItem(
            'hys-hidden-columns-items',
            JSON.stringify(hiddenColumns)
        );
    }, [hiddenColumns]);
    useEffect(() => {
        localStorage.setItem(
            'hys-column-order-items',
            JSON.stringify(columnOrder)
        );
    }, [columnOrder]);
    useEffect(() => {
        const closeMenuOnOutsideClick = (event) => {
            if (
                columnsMenuRef.current &&
                !columnsMenuRef.current.contains(event.target) &&
                !event.target.closest('[data-column-header="true"]')
            ) {
                columnsMenuRef.current.open = false;
            }
        };

        document.addEventListener('mousedown', closeMenuOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeMenuOnOutsideClick);
    }, []);

    //const visibleItemColumnCount = itemColumnKeys.length - hiddenColumns.length;
    // Detay paneli (Sunucu taraflı sayfalı hareketler)
    const [detailWarehouseId, setDetailWarehouseId] = useState(null);
    const [detailPage, setDetailPage] = useState(1);
    const [detailPageSize, setDetailPageSize] = useState(10);
    const [detailSortConfig, setDetailSortConfig] = useState({ key: null, direction: 'asc' });
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailData, setDetailData] = useState({ totalCount: 0, page: 1, pageSize: 10, totalPages: 0, items: [] });

    const [filters, setFilters] = useState({
        id: '', code: '', name: '', unit: '', category: '',
        totalStock: '', minStock: '', source: '', externalRef: '', status: '',
    });

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState(emptyForm);
    const [contextMenu, setContextMenu] = useState(null);

    const retryTimerRef = useRef(null);
    const formRef = useRef(null);

    const selectedItem = items.find((i) => i.id === selectedId);

    const openAddModal = () => {
        if (!hasPermission('items.create')) return;
        setError('');
        setEditingId(null);
        setFormData(emptyForm);
        setIsModalOpen(true);
    };

    const openEditModal = (item) => {
        if (!item || !hasPermission('items.update')) return;
        setError('');
        setEditingId(item.id);
        setFormData({
            code: item.code || '',
            name: item.name || '',
            unit: item.unit || 'Adet',
            category: item.category || 'Sarf Malzeme',
            minimumStockLevel: item.minimumStockLevel ?? 0,
            sourceType: item.sourceType || 1,
            externalReferenceId: item.externalReferenceId || '',
            isActive: item.isActive ?? true,
        });
        setIsModalOpen(true);
    };
    const resizeColumn = (event, key) => {
        event.preventDefault();
        event.stopPropagation();

        const startX = event.clientX;
        const startWidth = columnWidths[key] ?? 100;

        const handleMove = (moveEvent) => {
            const nextWidth = Math.max(70, startWidth + moveEvent.clientX - startX);
            setColumnWidths((previous) => ({ ...previous, [key]: nextWidth }));
        };

        const handleUp = () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };

        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
    };
    const moveItemColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey || sourceKey === targetKey) {
            setDraggedColumn(null);
            return;
        }

        setColumnOrder((currentOrder) => {
            const nextOrder = currentOrder.filter((key) => key !== sourceKey);
            const targetIndex = nextOrder.indexOf(targetKey);
            if (targetIndex < 0) return currentOrder;

            nextOrder.splice(targetIndex + (insertBefore ? 0 : 1), 0, sourceKey);
            return nextOrder;
        });
        setHiddenColumns((current) =>
            current.filter((key) => key !== sourceKey)
        );
        setDraggedColumn(null);
    };
    const hideDraggedColumn = (event) => {
        event.preventDefault();

        if (!draggedColumn || visibleItemColumnKeys.length <= 1) return;

        setHiddenColumns((current) =>
            current.includes(draggedColumn)
                ? current
                : [...current, draggedColumn]
        );

        setDraggedColumn(null);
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
                    if (selectedItem) {
                        openEditModal(selectedItem);
                    } else {
                        setError('Düzenlemek için önce tablodan bir malzeme satırına tıklayıp seçin.');
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isModalOpen, isShortcutModalOpen, selectedItem, contextMenu, shortcutMap]);

    const fetchItems = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);

        try {
            setLoading(true);
            setError('');
            const response = await apiFetch(API_URL);
            if (!response.ok) throw new Error('Malzemeler getirilirken sunucu hatası oluştu.');
            setItems(await response.json());
            setLoading(false);
        } catch (err) {
            if (retryAttempt < 4) {
                retryTimerRef.current = setTimeout(() => fetchItems(retryAttempt + 1), 1500);
            } else {
                setError('Backend sunucusuna bağlanılamadı: ' + err.message);
                setLoading(false);
            }
        }
    };

    const fetchItemsRef = useRef(fetchItems);
    useEffect(() => {
        fetchItemsRef.current = fetchItems;
    });

    useEffect(() => {
        fetchItemsRef.current();
        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, []);

    // Seçili malzemenin hareketlerini SAYFA SAYFA (Varsayılan 10, Max 100) çek
    useEffect(() => {
        if (!selectedId) return;

        let cancelled = false;
        const loadDetailMovements = async () => {
            try {
                setDetailLoading(true);
                const whParam = detailWarehouseId !== null ? `&warehouseId=${detailWarehouseId}` : '';
                const url = `${MOVEMENTS_BY_ITEM_URL}/${selectedId}?page=${detailPage}&pageSize=${detailPageSize}${whParam}`;
                const res = await apiFetch(url);
                if (!res.ok) throw new Error('Hareketler alınamadı.');
                const data = await res.json();
                if (!cancelled) {
                    setDetailData(data);
                }
            } catch {
                if (!cancelled) {
                    setDetailData({ totalCount: 0, page: 1, pageSize: detailPageSize, totalPages: 0, items: [] });
                }
            } finally {
                if (!cancelled) setDetailLoading(false);
            }
        };

        loadDetailMovements();
        return () => { cancelled = true; };
    }, [selectedId, detailWarehouseId, detailPage, detailPageSize]);

    const handleRowClick = (item) => {
        setError('');
        if (selectedId === item.id) {
            setSelectedId(null);
        } else {
            setSelectedId(item.id);
            setDetailWarehouseId(null);
            setDetailPage(1);
            setDetailSortConfig({ key: null, direction: 'asc' });
        }
    };

    const handleFilterChange = (field, value) => {
        setFilters((prev) => ({ ...prev, [field]: value }));
        setPage(1);
    };

    const filteredItems = items.filter((item) => {
        const match = (val, filterVal) =>
            String(val ?? '')
                .toLocaleLowerCase('tr-TR')
                .includes(filterVal.trim().toLocaleLowerCase('tr-TR'));

        const sourceText = SOURCE_LABELS[item.sourceType] || String(item.sourceType);
        const statusText = item.isActive ? 'Aktif' : 'Pasif';

        return (
            match(item.id, filters.id) &&
            match(item.code, filters.code) &&
            match(item.name, filters.name) &&
            match(item.unit, filters.unit) &&
            match(item.category, filters.category) &&
            match(item.totalStock ?? 0, filters.totalStock) &&
            match(item.minimumStockLevel, filters.minStock) &&
            match(sourceText, filters.source) &&
            match(item.externalReferenceId || '-', filters.externalRef) &&
            match(statusText, filters.status)
        );
    });

    const sortedItems = sortRows(filteredItems, sortConfig, (row, key) => {
        if (key === 'sourceType') return SOURCE_LABELS[row.sourceType] || String(row.sourceType);
        if (key === 'isActive') return row.isActive ? 'Aktif' : 'Pasif';
        return row[key];
    });

    const { pagedRows, safePage, totalPages, totalCount, safeSize } = paginateRows(sortedItems, page, pageSize);

    const sortedDetailMovements = sortRows(detailData.items || [], detailSortConfig, (row, key) => {
        if (key === 'movementType') return row.movementType === 1 ? 'Giriş' : 'Çıkış';
        if (key === 'warehouse') return `${row.warehouseCode} - ${row.warehouseName}`;
        return row[key];
    });

    const hasActiveFilter = Object.values(filters).some((v) => v.trim() !== '');

    const clearFilters = () => {
        setFilters({
            id: '', code: '', name: '', unit: '', category: '',
            totalStock: '', minStock: '', source: '', externalRef: '', status: '',
        });
        setPage(1);
    };

    const handleRowContextMenu = (e, item) => {
        e.preventDefault();
        setSelectedId(item.id);
        setDetailWarehouseId(null);
        setDetailPage(1);
        setError('');
        setContextMenu({ x: e.clientX, y: e.clientY, item });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setError('');

        const payload = {
            code: formData.code.trim(),
            name: formData.name.trim(),
            unit: formData.unit,
            category: formData.category,
            minimumStockLevel: Number(formData.minimumStockLevel) || 0,
            isActive: formData.isActive,
            sourceType: Number(formData.sourceType),
            externalReferenceId: formData.externalReferenceId.trim() || null,
        };

        try {
            const isEdit = editingId !== null;
            const url = isEdit ? `${API_URL}/${editingId}` : API_URL;
            const method = isEdit ? 'PUT' : 'POST';

            const response = await apiFetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                throw new Error(
                    isEdit ? 'Malzeme güncellenemedi.' : 'Malzeme kaydedilemedi.'
                );
            }

            setIsModalOpen(false);
            await fetchItems();
        } catch (err) {
            setError('İşlem hatası: ' + err.message);
        }
    };

    const visibleItemColumnKeys = columnOrder.filter(
        (key) => !hiddenColumns.includes(key)
    );
    const tableRows = itemGrouping.groupKeys.length > 0 ? sortedItems : pagedRows;

    const totalColumnWidth = visibleItemColumnKeys.reduce(
        (total, key) => total + (columnWidths[key] ?? 100),
        0
    );

    return (
        <div className="hys-items-page" style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2
                    style={{
                        margin: 0,
                        fontSize: '20px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '18px',
                    }}
                >
                    Malzeme Kartları &amp; Stok Özeti

                    <ExcelExportButton
                        permissionModule="items"
                        rows={sortedItems}
                        fileName="Malzeme_Kartlari"
                        sheetName="Malzemeler"
                        columnWidths={columnWidths}
                        columns={visibleItemColumnKeys.map((key) => ({
                            key,
                            header: itemColumnLabels[key],
                            value: key === 'sourceType'
                                ? (item) => SOURCE_LABELS[item.sourceType] || item.sourceType
                                : key === 'externalReferenceId'
                                    ? (item) => item.externalReferenceId || '-'
                                    : key === 'isActive'
                                        ? (item) => item.isActive ? 'Aktif' : 'Pasif'
                                        : key === 'totalStock'
                                            ? (item) => item.totalStock ?? 0
                                            : key,
                        }))}
                    />
                <details ref={columnsMenuRef} style={{ position: 'relative' }}>
                    <summary
                        title="Gizli sütunları görmek için aç"
                        style={{ cursor: 'pointer', listStyle: 'none' }}
                    >
                        ☷
                    </summary>

                    <div
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={hideDraggedColumn}
                        style={{
                            position: 'absolute',
                            top: '30px',
                            left: 0,
                            zIndex: 10,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            width: '210px',
                            minHeight: hiddenColumns.length === 0 ? '110px' : undefined,
                            maxHeight: '260px',
                            overflowY: 'auto',
                            padding: '0 10px 10px',
                            background: '#fff',
                            border: '1px dashed #cbd5e1',
                            borderRadius: '6px',
                            boxShadow: '0 4px 12px #0002',
                            transform: `translate(${columnPopupOffset.x}px, ${columnPopupOffset.y}px)`,
                        }}
                    >
                        <div
                            onPointerDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                popupDragStart.current = {
                                    pointerId: event.pointerId,
                                    x: event.clientX,
                                    y: event.clientY,
                                    offsetX: columnPopupOffset.x,
                                    offsetY: columnPopupOffset.y,
                                };
                                event.currentTarget.setPointerCapture(event.pointerId);
                            }}
                            onPointerMove={(event) => {
                                const start = popupDragStart.current;
                                if (!start || start.pointerId !== event.pointerId) return;
                                setColumnPopupOffset({
                                    x: start.offsetX + event.clientX - start.x,
                                    y: start.offsetY + event.clientY - start.y,
                                });
                            }}
                            onPointerUp={(event) => {
                                if (popupDragStart.current?.pointerId === event.pointerId) {
                                    popupDragStart.current = null;
                                    event.currentTarget.releasePointerCapture(event.pointerId);
                                }
                            }}
                            style={{
                                margin: '0 -10px 2px',
                                padding: '8px 10px',
                                background: '#f8fafc',
                                borderBottom: '1px solid #e2e8f0',
                                cursor: 'move',
                                touchAction: 'none',
                                fontSize: '12px',
                                fontWeight: 600,
                                color: '#475569',
                            }}
                            title="Popup'ı taşımak için sürükle"
                        >
                            Gizli sütunlar · taşımak için sürükle
                        </div>
                        {hiddenColumns
                            .slice()
                            .sort((a, b) =>
                                itemColumnLabels[a].localeCompare(itemColumnLabels[b], 'tr')
                            )
                            .length === 0 ? (
                                <div style={{ display: 'grid', placeItems: 'center', flex: 1, minHeight: '64px', padding: '8px', color: '#64748b', fontSize: '12px', textAlign: 'center' }}>
                                    Gizli sütun yok. Bir sütunu buraya sürükleyerek gizleyebilirsin.
                                </div>
                            ) : hiddenColumns
                            .slice()
                            .sort((a, b) =>
                                itemColumnLabels[a].localeCompare(itemColumnLabels[b], 'tr')
                            )
                            .map((key) => (
                                <button
                                    key={key}
                                    type="button"
                                    draggable
                                    onDragStart={() => setDraggedColumn(key)}
                                    onClick={() =>
                                        setHiddenColumns((current) =>
                                            current.filter((item) => item !== key)
                                        )
                                    }
                                    title="Tabloya geri eklemek için başlığa sürükle veya tıkla"
                                    style={{
                                        padding: '6px 9px',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: '5px',
                                        background: '#f1f5f9',
                                        cursor: 'grab',
                                        textAlign: 'left',
                                    }}
                                >
                                    {itemColumnLabels[key]}
                                </button>
                            ))}
                    </div>
                </details>
                </h2>
                <div style={{ fontSize: '13px', color: '#64748b' }}>
                    Filtrelenen: <strong>{totalCount}</strong> / Toplam: <strong>{items.length}</strong>
                    {hasActiveFilter && (
                        <button
                            onClick={clearFilters}
                            style={{ marginLeft: '10px', padding: '4px 10px', fontSize: '12px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer' }}
                        >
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
                <p style={{ color: '#475569' }}>Malzemeler yükleniyor...</p>
            ) : (
                <>
                    <ColumnGroupingBar
                        permissionModule="items"
                        columns={itemColumnKeys.map((key) => ({ key, label: itemColumnLabels[key] }))}
                        groupKeys={itemGrouping.groupKeys}
                        setGroupKeys={itemGrouping.setGroupKeys}
                    />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                            <table
                                style={{
                                    width: `${totalColumnWidth}px`,
                                    minWidth: `${totalColumnWidth}px`,
                                    tableLayout: 'fixed',
                                    borderCollapse: 'collapse',
                                    textAlign: 'left',
                                    fontSize: '14px',
                                }}
                            >
                                <colgroup>
                                    {visibleItemColumnKeys.map((key) => (
                                        <col
                                            key={key}
                                            style={{
                                                width: `${columnWidths[key] ?? 100}px`,
                                            }}
                                        />
                                    ))}
                                </colgroup>
                            <thead>
                                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                        {visibleItemColumnKeys.map((key) => (
                                            <SortableTh
                                                key={key}
                                                label={itemColumnLabels[key]}
                                                sortKey={key}
                                                sortConfig={sortConfig}
                                                onSort={(sortKey, event) =>
                                                    setSortConfig((previous) => toggleSort(previous, sortKey, event.shiftKey))
                                                }
                                                onResizeStart={(event) => resizeColumn(event, key)}
                                                onColumnDragStart={setDraggedColumn}
                                                onColumnDrop={moveItemColumn}
                                                style={{ width: `${columnWidths[key] ?? 100}px` }}
                                            />
                                        ))}
                                    </tr>
                                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                                        {visibleItemColumnKeys.map((key) => {
                                            const filterField = itemFilterFields[key];

                                            return (
                                                <th key={key} style={{ padding: '5px' }}>
                                                    <input
                                                        style={filterInputStyle}
                                                        placeholder={itemFilterPlaceholders[key]}
                                                        value={filters[filterField]}
                                                        onChange={(event) =>
                                                            handleFilterChange(filterField, event.target.value)
                                                        }
                                                    />
                                                </th>
                                            );
                                        })}
                                    </tr>
                            </thead>
                            <tbody>
                                {tableRows.length === 0 ? (
                                    <tr>
                                            <td colSpan={Math.max(1, visibleItemColumnKeys.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {items.length === 0
                                                ? `Henüz kayıtlı malzeme yok. Alttaki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun malzeme bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={tableRows}
                                        groupKeys={itemGrouping.groupKeys}
                                        columns={itemColumnKeys.map((key) => ({ key, label: itemColumnLabels[key] }))}
                                        getGroupValue={(row, key) => {
                                            if (key === 'totalStock') return `${row.totalStock ?? 0} ${row.unit}`;
                                            if (key === 'sourceType') return SOURCE_LABELS[row.sourceType] || row.sourceType;
                                            if (key === 'externalReferenceId') return row.externalReferenceId || '-';
                                            if (key === 'isActive') return row.isActive ? 'Aktif' : 'Pasif';
                                            return row[key];
                                        }}
                                        colSpan={visibleItemColumnKeys.length}
                                        renderRow={(item) => {
                                        const isSelected = item.id === selectedId;
                                        const total = item.totalStock ?? 0;
                                        const isLow = total <= (item.minimumStockLevel ?? 0) && (item.minimumStockLevel ?? 0) > 0;
                                        return (
                                            <Fragment key={item.id}>
                                                <tr
                                                    onClick={() => handleRowClick(item)}
                                                    onDoubleClick={() => openEditModal(item)}
                                                    onContextMenu={(e) => handleRowContextMenu(e, item)}
                                                    title="Detayları ve hareketleri görmek için tek tıkla, düzenlemek için çift tıkla / sağ tıkla"
                                                    style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: isSelected ? '#dbeafe' : '#ffffff', cursor: 'pointer', userSelect: 'none' }}
                                                >
                                                    {visibleItemColumnKeys.map((key) => {
                                                        if (key === 'totalStock') {
                                                            return (
                                                                <td
                                                                    key={key}
                                                                    style={{
                                                                        padding: '10px',
                                                                        fontWeight: '700',
                                                                        color: isLow ? '#dc2626' : '#0f766e',
                                                                    }}
                                                                >
                                                                    {total} {item.unit}
                                                                </td>
                                                            );
                                                        }

                                                        if (key === 'isActive') {
                                                            return (
                                                                <td key={key} style={{ padding: '10px' }}>
                                                                    <span
                                                                        style={{
                                                                            padding: '2px 8px',
                                                                            borderRadius: '999px',
                                                                            fontSize: '12px',
                                                                            backgroundColor: item.isActive ? '#dcfce7' : '#fee2e2',
                                                                            color: item.isActive ? '#166534' : '#991b1b',
                                                                        }}
                                                                    >
                                                                        {item.isActive ? 'Aktif' : 'Pasif'}
                                                                    </span>
                                                                </td>
                                                            );
                                                        }

                                                        let value = item[key];
                                                        if (key === 'sourceType') {
                                                            value = SOURCE_LABELS[item.sourceType] || item.sourceType;
                                                        } else if (key === 'externalReferenceId') {
                                                            value = item.externalReferenceId || '-';
                                                        }

                                                        return (
                                                            <td
                                                                key={key}
                                                                style={{
                                                                    padding: '10px',
                                                                    fontWeight: key === 'code' ? '600' : 'normal',
                                                                }}
                                                            >
                                                                {value}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>

                                                {/* Seçili Satırın Alt Detayı: Depo Dağılımı + Sayfalı & Sıralanabilir Hareketler */}
                                                {isSelected && (
                                                    <tr style={{ backgroundColor: '#f0f9ff', borderBottom: '2px solid #93c5fd' }}>
                                                        <td colSpan={Math.max(1, visibleItemColumnKeys.length)} style={{ padding: '14px 18px' }}>
                                                            <div style={{ fontSize: '13px', fontWeight: '600', color: '#0369a1', marginBottom: '8px' }}>
                                                                📦 {item.code} - {item.name} | Depo Bazlı Stok Dağılımı (Tıklayarak depo hareketlerini süzebilirsin):
                                                            </div>

                                                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => { setDetailWarehouseId(null); setDetailPage(1); }}
                                                                    style={{
                                                                        padding: '6px 12px',
                                                                        borderRadius: '6px',
                                                                        fontSize: '13px',
                                                                        fontWeight: '600',
                                                                        cursor: 'pointer',
                                                                        border: detailWarehouseId === null ? '2px solid #0284c7' : '1px solid #bae6fd',
                                                                        backgroundColor: detailWarehouseId === null ? '#0284c7' : '#ffffff',
                                                                        color: detailWarehouseId === null ? '#ffffff' : '#0369a1',
                                                                    }}
                                                                >
                                                                    Tüm Depolar ({total} {item.unit})
                                                                </button>

                                                                {item.warehouseStocks?.map((ws) => {
                                                                    const activeWh = detailWarehouseId === ws.warehouseId;
                                                                    return (
                                                                        <button
                                                                            key={ws.warehouseId}
                                                                            type="button"
                                                                            onClick={() => { setDetailWarehouseId(ws.warehouseId); setDetailPage(1); }}
                                                                            style={{
                                                                                padding: '6px 12px',
                                                                                borderRadius: '6px',
                                                                                fontSize: '13px',
                                                                                cursor: 'pointer',
                                                                                border: activeWh ? '2px solid #0284c7' : '1px solid #bae6fd',
                                                                                backgroundColor: activeWh ? '#0284c7' : '#ffffff',
                                                                                color: activeWh ? '#ffffff' : '#1e293b',
                                                                            }}
                                                                        >
                                                                            <strong>{ws.warehouseCode} - {ws.warehouseName}:</strong>{' '}
                                                                            <span style={{ fontWeight: '700', color: activeWh ? '#ffffff' : '#0369a1' }}>
                                                                                {ws.stock} {item.unit}
                                                                            </span>
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>

                                                            <div style={{ backgroundColor: '#ffffff', border: '1px solid #bae6fd', borderRadius: '6px', overflow: 'hidden', paddingBottom: '8px' }}>
                                                                {detailLoading ? (
                                                                    <p style={{ padding: '12px', margin: 0, fontSize: '13px', color: '#475569' }}>Hareketler yükleniyor...</p>
                                                                ) : sortedDetailMovements.length === 0 ? (
                                                                    <p style={{ padding: '12px', margin: 0, fontSize: '13px', color: '#64748b' }}>Bu malzeme için hareket kaydı bulunmuyor.</p>
                                                                    ) : (

                                                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                                                                        <thead>
                                                                            <tr style={{ backgroundColor: '#e0f2fe', borderBottom: '1px solid #bae6fd', color: '#0c4a6e' }}>
                                                                                <SortableTh label="Fiş No" sortKey="documentNo" sortConfig={detailSortConfig} onSort={(k, event) => setDetailSortConfig((p) => toggleSort(p, k, event.shiftKey))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Tarih" sortKey="movementDate" sortConfig={detailSortConfig} onSort={(k, event) => setDetailSortConfig((p) => toggleSort(p, k, event.shiftKey))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Tür" sortKey="movementType" sortConfig={detailSortConfig} onSort={(k, event) => setDetailSortConfig((p) => toggleSort(p, k, event.shiftKey))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Depo" sortKey="warehouse" sortConfig={detailSortConfig} onSort={(k, event) => setDetailSortConfig((p) => toggleSort(p, k, event.shiftKey))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Miktar" sortKey="quantity" sortConfig={detailSortConfig} onSort={(k, event) => setDetailSortConfig((p) => toggleSort(p, k, event.shiftKey))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Birim Fiyat" sortKey="unitPrice" sortConfig={detailSortConfig} onSort={(k, event) => setDetailSortConfig((p) => toggleSort(p, k, event.shiftKey))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Tutar" sortKey="totalAmount" sortConfig={detailSortConfig} onSort={(k, event) => setDetailSortConfig((p) => toggleSort(p, k, event.shiftKey))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Açıklama" sortKey="description" sortConfig={detailSortConfig} onSort={(k, event) => setDetailSortConfig((p) => toggleSort(p, k, event.shiftKey))} style={{ padding: '8px' }} />
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody>
                                                                            {sortedDetailMovements.map((mov) => {
                                                                                const isIn = mov.movementType === 1;
                                                                                return (
                                                                                    <tr
                                                                                        key={mov.id}
                                                                                        onDoubleClick={(e) => {
                                                                                            e.stopPropagation();
                                                                                            onOpenMovement?.(mov);
                                                                                        }}
                                                                                        title="İlgili hareketi açmak için çift tıkla"
                                                                                        style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                                                                                    >
                                                                                        <td style={{ padding: '8px', fontWeight: '600' }}>{mov.documentNo}</td>
                                                                                        <td style={{ padding: '8px' }}>{String(mov.movementDate || '').slice(0, 10)}</td>
                                                                                        <td style={{ padding: '8px' }}>
                                                                                            <span style={{ padding: '2px 7px', borderRadius: '999px', fontSize: '11px', fontWeight: '600', backgroundColor: isIn ? '#dcfce7' : '#fee2e2', color: isIn ? '#166534' : '#991b1b' }}>
                                                                                                {isIn ? '+ Giriş' : '- Çıkış'}
                                                                                            </span>
                                                                                        </td>
                                                                                        <td style={{ padding: '8px' }}>{mov.warehouseCode} - {mov.warehouseName}</td>
                                                                                        <td style={{ padding: '8px', fontWeight: '600' }}>{mov.quantity} {item.unit}</td>
                                                                                        <td style={{ padding: '8px' }}>{Number(mov.unitPrice).toFixed(2)}</td>
                                                                                        <td style={{ padding: '8px' }}>{Number(mov.totalAmount).toFixed(2)}</td>
                                                                                        <td style={{ padding: '8px', color: '#475569' }}>{mov.description || '-'}</td>
                                                                                    </tr>
                                                                                );
                                                                            })}
                                                                        </tbody>
                                                                    </table>
                                                                )}

                                                                {detailData.totalCount > 0 && (
                                                                    <div style={{ padding: '0 10px' }}>
                                                                        <PaginationBar
                                                                            page={detailData.page || detailPage}
                                                                            totalPages={detailData.totalPages || 1}
                                                                            totalCount={detailData.totalCount || 0}
                                                                            pageSize={detailPageSize}
                                                                            onPageChange={setDetailPage}
                                                                            onPageSizeChange={(newSize) => {
                                                                                setDetailPageSize(newSize);
                                                                                setDetailPage(1);
                                                                            }}
                                                                        />
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    }}
                                    />
                                )}
                            </tbody>
                        </table>
                    </div>

                    {itemGrouping.groupKeys.length === 0 && <PaginationBar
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
                <button disabled={!hasPermission('items.create')} onClick={openAddModal} style={{ padding: '10px 20px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                    + Ekle ({shortcutMap.NEW_RECORD})
                </button>

                <button
                    onClick={() => openEditModal(selectedItem)}
                    disabled={!selectedItem || !hasPermission('items.update')}
                    style={{ padding: '10px 20px', backgroundColor: selectedItem ? '#0f766e' : '#cbd5e1', color: selectedItem ? '#ffffff' : '#64748b', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: selectedItem ? 'pointer' : 'not-allowed' }}
                >
                    ✎ Düzenle ({shortcutMap.EDIT_RECORD})
                </button>

                <span style={{ fontSize: '12px', color: '#64748b', marginLeft: 'auto' }}>
                    İpucu: Satıra tek tıkla (Depo detayı ve hareketler açılır) • {shortcutMap.NEW_RECORD} (Yeni) • {shortcutMap.EDIT_RECORD} / Çift Tık (Düzenle)
                </span>
            </div>

            {contextMenu && (
                <div style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000, minWidth: '190px', overflow: 'hidden', textAlign: 'left' }}>
                    <button disabled={!hasPermission('items.update')} onClick={() => openEditModal(contextMenu.item)} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '14px' }}>
                        ✎ Düzenle ({contextMenu.item.code}) - {shortcutMap.EDIT_RECORD}
                    </button>
                    <button disabled={!hasPermission('items.create')} onClick={openAddModal} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', cursor: 'pointer', fontSize: '14px' }}>
                        + Yeni Malzeme Ekle ({shortcutMap.NEW_RECORD})
                    </button>
                </div>
            )}

            {isModalOpen && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
                    <div style={{ width: 'min(500px, 92vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', textAlign: 'left', maxHeight: '92vh', overflowY: 'auto' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '16px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                            {editingId !== null ? `Malzeme Düzenle (ID: ${editingId})` : 'Yeni Malzeme Kartı Ekle'}
                        </h2>

                        <form ref={formRef} onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Malzeme Kodu *</label>
                                    <input type="text" autoFocus placeholder="Örn: MLZ-001" value={formData.code} onChange={(e) => setFormData({ ...formData, code: e.target.value })} required style={inputStyle} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Birim *</label>
                                    <select value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })} style={inputStyle}>
                                        <option value="Adet">Adet</option>
                                        <option value="Kg">Kg</option>
                                        <option value="Ton">Ton</option>
                                        <option value="Metre">Metre</option>
                                        <option value="m²">m²</option>
                                        <option value="m³">m³</option>
                                        <option value="Litre">Litre</option>
                                        <option value="Kutu">Kutu</option>
                                        <option value="Paket">Paket</option>
                                        <option value="Saat">Saat</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Malzeme Adı *</label>
                                <input type="text" placeholder="Örn: Dizüstü Bilgisayar / İnşaat Demiri" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required style={inputStyle} />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Tür / Kategori</label>
                                    <select value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} style={inputStyle}>
                                        <option value="Sarf Malzeme">Sarf Malzeme</option>
                                        <option value="Demirbaş">Demirbaş</option>
                                        <option value="Hammadde">Hammadde</option>
                                        <option value="Ticari Mal">Ticari Mal</option>
                                        <option value="Hizmet / Hakediş">Hizmet / Hakediş</option>
                                        <option value="Genel">Genel</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Kritik Stok Sınırı</label>
                                    <input type="number" step="0.01" min="0" value={formData.minimumStockLevel} onChange={(e) => setFormData({ ...formData, minimumStockLevel: e.target.value })} style={inputStyle} />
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

                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', cursor: 'pointer', marginTop: '4px' }}>
                                <input type="checkbox" checked={formData.isActive} onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })} />
                                Malzeme Aktif
                            </label>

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

export default ItemsPage;
