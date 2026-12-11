import { useEffect, useRef, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ExcelExportButton from '../components/ExcelExportButton';
import useTablePreferences from '../hooks/useTablePreferences';

const API_URL = 'https://localhost:7027/api/warehouses';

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

const emptyForm = {
    code: '',
    name: '',
    location: '',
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

function WarehousesPage({ shortcutMap, isShortcutModalOpen }) {
    const [warehouses, setWarehouses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedId, setSelectedId] = useState(null);

    const [filters, setFilters] = useState({
        id: '',
        code: '',
        name: '',
        location: '',
        source: '',
        externalRef: '',
        status: '',
    });

    // Sıralama ve Sayfalama durumları
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState(emptyForm);
    const [contextMenu, setContextMenu] = useState(null);
    const [columnWidths, setColumnWidths] = useTablePreferences('warehouses', {
        id: 70,
        code: 120,
        name: 180,
        location: 140,
        sourceType: 160,
        externalReferenceId: 150,
        isActive: 95,
    });
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('hys-hidden-columns-warehouses')) || [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        localStorage.setItem(
            'hys-hidden-columns-warehouses',
            JSON.stringify(hiddenColumns)
        );
    }, [hiddenColumns]);
    const [columnOrder, setColumnOrder] = useState(() => {
        const defaultOrder = [
            'id',
            'code',
            'name',
            'location',
            'sourceType',
            'externalReferenceId',
            'isActive',
        ];

        try {
            const saved = JSON.parse(
                localStorage.getItem('hys-column-order-warehouses')
            );

            return Array.isArray(saved)
                ? [...defaultOrder.filter((key) => saved.includes(key)), ...defaultOrder.filter((key) => !saved.includes(key))]
                : defaultOrder;
        } catch {
            return defaultOrder;
        }
    });
    useEffect(() => {
        localStorage.setItem(
            'hys-column-order-warehouses',
            JSON.stringify(columnOrder)
        );
    }, [columnOrder]);
    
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
    const [draggedColumn, setDraggedColumn] = useState(null);

    const moveColumn = (targetKey) => {
        if (!draggedColumn) return;
        if (draggedColumn === targetKey) {
            setHiddenColumns((current) =>
                current.filter((key) => key !== draggedColumn)
            );
            setDraggedColumn(null);
            return;
        }
        setColumnOrder((currentOrder) => {
            const nextOrder = currentOrder.filter((key) => key !== draggedColumn);
            const targetIndex = nextOrder.indexOf(targetKey);
            nextOrder.splice(targetIndex + 1, 0, draggedColumn);
            return nextOrder;
        });

        // Gizli bir sütun başlığa bırakıldıysa tekrar görünür yap.
        setHiddenColumns((current) =>
            current.filter((key) => key !== draggedColumn)
        );

        setDraggedColumn(null);
    };

    const hideDraggedColumn = (event) => {
        event.preventDefault();

        if (!draggedColumn || visibleColumnCount <= 1) return;

        setHiddenColumns((current) =>
            current.includes(draggedColumn)
                ? current
                : [...current, draggedColumn]
        );

        setDraggedColumn(null);
    };
    const retryTimerRef = useRef(null);
    const formRef = useRef(null);
    const columnsMenuRef = useRef(null);
    const selectedWarehouse = warehouses.find((w) => w.id === selectedId);

    const openAddModal = () => {
        setError('');
        setEditingId(null);
        setFormData(emptyForm);
        setIsModalOpen(true);
    };

    const openEditModal = (warehouse) => {
        if (!warehouse) return;
        setError('');
        setEditingId(warehouse.id);
        setFormData({
            code: warehouse.code || '',
            name: warehouse.name || '',
            location: warehouse.location || '',
            sourceType: warehouse.sourceType || 1,
            externalReferenceId: warehouse.externalReferenceId || '',
            isActive: warehouse.isActive ?? true,
        });
        setIsModalOpen(true);
    };

    useEffect(() => {
        const closeMenu = () => setContextMenu(null);
        window.addEventListener('click', closeMenu);
        return () => window.removeEventListener('click', closeMenu);
    }, []);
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

        return () => {
            document.removeEventListener('mousedown', closeMenuOnOutsideClick);
        };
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
                    if (selectedWarehouse) {
                        openEditModal(selectedWarehouse);
                    } else {
                        setError('Düzenlemek için önce tablodan bir satıra tıklayıp seçin.');
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isModalOpen, isShortcutModalOpen, selectedWarehouse, contextMenu, shortcutMap]);

    const fetchWarehouses = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);

        try {
            setLoading(true);
            setError('');
            const response = await fetch(API_URL);
            if (!response.ok) throw new Error('Depolar getirilirken sunucu hatası oluştu.');
            setWarehouses(await response.json());
            setLoading(false);
        } catch (err) {
            if (retryAttempt < 4) {
                retryTimerRef.current = setTimeout(() => fetchWarehouses(retryAttempt + 1), 1500);
            } else {
                setError('Backend sunucusuna bağlanılamadı: ' + err.message);
                setLoading(false);
            }
        }
    };

    useEffect(() => {
        fetchWarehouses();
        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, []);

    const handleFilterChange = (field, value) => {
        setFilters((prev) => ({ ...prev, [field]: value }));
        setPage(1);
    };

    const filteredWarehouses = warehouses.filter((w) => {
        const match = (val, filterVal) =>
            String(val ?? '')
                .toLocaleLowerCase('tr-TR')
                .includes(filterVal.trim().toLocaleLowerCase('tr-TR'));

        const sourceText = SOURCE_LABELS[w.sourceType] || String(w.sourceType);
        const statusText = w.isActive ? 'Aktif' : 'Pasif';

        return (
            match(w.id, filters.id) &&
            match(w.code, filters.code) &&
            match(w.name, filters.name) &&
            match(w.location || '-', filters.location) &&
            match(sourceText, filters.source) &&
            match(w.externalReferenceId || '-', filters.externalRef) &&
            match(statusText, filters.status)
        );
    });

    // Sıralama uygula
    const sortedWarehouses = sortRows(filteredWarehouses, sortConfig, (row, key) => {
        if (key === 'sourceType') return SOURCE_LABELS[row.sourceType] || String(row.sourceType);
        if (key === 'isActive') return row.isActive ? 'Aktif' : 'Pasif';
        return row[key];
    });

    // Sayfalama uygula
    const { pagedRows, safePage, totalPages, totalCount, safeSize } = paginateRows(sortedWarehouses, page, pageSize);

    const hasActiveFilter = Object.values(filters).some((v) => v.trim() !== '');

    const clearFilters = () => {
        setFilters({ id: '', code: '', name: '', location: '', source: '', externalRef: '', status: '' });
        setPage(1);
    };

    const handleRowContextMenu = (e, warehouse) => {
        e.preventDefault();
        setSelectedId(warehouse.id);
        setError('');
        setContextMenu({ x: e.clientX, y: e.clientY, warehouse });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setError('');

        const payload = {
            code: formData.code.trim(),
            name: formData.name.trim(),
            location: formData.location.trim() || null,
            isActive: formData.isActive,
            sourceType: Number(formData.sourceType),
            externalReferenceId: formData.externalReferenceId.trim() || null,
        };

        try {
            const isEdit = editingId !== null;
            const url = isEdit ? `${API_URL}/${editingId}` : API_URL;
            const method = isEdit ? 'PUT' : 'POST';

            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!response.ok) throw new Error(isEdit ? 'Depo güncellenemedi.' : 'Depo kaydedilemedi.');

            setIsModalOpen(false);
            await fetchWarehouses();
        } catch (err) {
            setError('İşlem hatası: ' + err.message);
        }
    };
    const columnKeys = [
        'id',
        'code',
        'name',
        'location',
        'sourceType',
        'externalReferenceId',
        'isActive',
    ];
    const isColumnVisible = (key) => !hiddenColumns.includes(key);
    const visibleColumnCount = columnKeys.filter(isColumnVisible).length;
    const warehouseColumns = [
        { key: 'id', label: 'ID', filterKey: 'id', placeholder: 'Ara...', cell: (w) => w.id },
        { key: 'code', label: 'Kod', filterKey: 'code', placeholder: 'İçerir...', cell: (w) => w.code },
        { key: 'name', label: 'Depo Adı', filterKey: 'name', placeholder: 'İçerir...', cell: (w) => w.name },
        { key: 'location', label: 'Konum', filterKey: 'location', placeholder: 'İçerir...', cell: (w) => w.location || '-' },
        { key: 'sourceType', label: 'Kaynak', filterKey: 'source', placeholder: 'İçerir...', cell: (w) => SOURCE_LABELS[w.sourceType] || w.sourceType },
        { key: 'externalReferenceId', label: 'Dış Ref', filterKey: 'externalRef', placeholder: 'İçerir...', cell: (w) => w.externalReferenceId || '-' },
        { key: 'isActive', label: 'Durum', filterKey: 'status', placeholder: 'Aktif/Pasif', cell: (w) => w.isActive ? 'Aktif' : 'Pasif' },
    ];

    const visibleOrderedColumns = columnOrder
        .filter(isColumnVisible)
        .map((key) => warehouseColumns.find((column) => column.key === key))
        .filter(Boolean);
    const totalColumnWidth = columnKeys.reduce(
        (total, key) => total + (columnWidths[key] ?? 100),
        0
    );
    return (

        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '18px' }}>Depo Yönetimi
                    <ExcelExportButton
                        rows={sortedWarehouses}
                        columnWidths={columnWidths}
                        fileName="Depo_Tanimlari"
                        sheetName="Depolar"
                        columns={visibleOrderedColumns.map((column) => ({
                            key: column.key,
                            header: column.label,
                            value: column.cell,
                        }))}
                    />
                    <details ref={columnsMenuRef} style={{ position: 'relative' }}>
                        <summary
                            title="Gizli sütunları görmek ve geri eklemek için aç"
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
                                alignItems: 'stretch',
                                gap: '8px',
                                width: '180px',
                                maxHeight: '260px',
                                overflowY: 'auto',
                                padding: '10px',
                                background: '#fff',
                                border: '1px dashed #cbd5e1',
                                borderRadius: '6px',
                                boxShadow: '0 4px 12px #0002',
                            }}
                        >
                            {hiddenColumns
                                .map((key) => warehouseColumns.find((column) => column.key === key))
                                .filter(Boolean)
                                .sort((a, b) => a.label.localeCompare(b.label, 'tr'))
                                .map((column) => (
                                    <button
                                        key={column.key}
                                        type="button"
                                        draggable
                                        onDragStart={() => setDraggedColumn(column.key)}
                                        title="Tabloya geri eklemek için başlığa sürükle"
                                        style={{
                                            padding: '5px 9px',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: '5px',
                                            background: '#f1f5f9',
                                            cursor: 'grab',
                                            width: '100%',
                                        }}
                                    >
                                        {column.label}
                                    </button>
                                ))}
                        </div>
                    </details>
                </h2>
                <div style={{ fontSize: '13px', color: '#64748b' }}>
                    
                    Filtrelenen: <strong>{totalCount}</strong> / Toplam: <strong>{warehouses.length}</strong>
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
                <p style={{ color: '#475569' }}>Depolar yükleniyor...</p>
            ) : (
                <>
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
                                    {visibleOrderedColumns.map((column) => (
                                        <col
                                            key={column.key}
                                            style={{ width: `${columnWidths[column.key] ?? 100}px` }}
                                        />
                                    ))}
                                </colgroup>
                                <thead>
                                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                        {visibleOrderedColumns.map((column) => (
                                            <SortableTh
                                                key={column.key}
                                                label={column.label}
                                                sortKey={column.key}
                                                sortConfig={sortConfig}
                                                onSort={(key) => setSortConfig((previous) => toggleSort(previous, key))}
                                                onResizeStart={(event) => resizeColumn(event, column.key)}
                                                onColumnDragStart={setDraggedColumn}
                                                onColumnDrop={moveColumn}
                                                style={{ width: `${columnWidths[column.key]}px` }}
                                            />
                                        ))}
                                    </tr>

                                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                                        {visibleOrderedColumns.map((column) => (
                                            <th key={column.key} style={{ padding: '6px' }}>
                                                <input
                                                    style={filterInputStyle}
                                                    placeholder={column.placeholder}
                                                    value={filters[column.filterKey]}
                                                    onChange={(event) =>
                                                        handleFilterChange(column.filterKey, event.target.value)
                                                    }
                                                />
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                            <tbody>
                                {pagedRows.length === 0 ? (
                                    <tr>
                                            <td colSpan={Math.max(1, visibleColumnCount)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {warehouses.length === 0
                                                ? `Henüz kayıtlı depo yok. Alttaki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun depo bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    pagedRows.map((w) => {
                                        const isSelected = w.id === selectedId;
                                        return (
                                            <tr
                                                key={w.id}
                                                onClick={() => {
                                                    setSelectedId(w.id);
                                                    setError('');
                                                }}
                                                onDoubleClick={() => openEditModal(w)}
                                                onContextMenu={(e) => handleRowContextMenu(e, w)}
                                                title={`Seçmek için tıkla, düzenlemek için ${shortcutMap.EDIT_RECORD} / çift tıkla / sağ tıkla`}
                                                style={{
                                                    borderBottom: '1px solid #e2e8f0',
                                                    backgroundColor: isSelected ? '#dbeafe' : '#ffffff',
                                                    cursor: 'pointer',
                                                    userSelect: 'none',
                                                }}
                                            >
                                                {visibleOrderedColumns.map((column) => (
                                                    <td
                                                        key={column.key}
                                                        style={{
                                                            padding: '10px',
                                                            fontWeight: column.key === 'code' ? '600' : 'normal',
                                                        }}
                                                    >
                                                        {column.key === 'isActive' ? (
                                                            <span
                                                                style={{
                                                                    padding: '2px 8px',
                                                                    borderRadius: '999px',
                                                                    fontSize: '12px',
                                                                    backgroundColor: w.isActive ? '#dcfce7' : '#fee2e2',
                                                                    color: w.isActive ? '#166534' : '#991b1b',
                                                                }}
                                                            >
                                                                {column.cell(w)}
                                                            </span>
                                                        ) : (
                                                            column.cell(w)
                                                        )}
                                                    </td>
                                                ))}
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    <PaginationBar
                        page={safePage}
                        totalPages={totalPages}
                        totalCount={totalCount}
                        pageSize={safeSize}
                        onPageChange={setPage}
                        onPageSizeChange={setPageSize}
                    />
                </>
            )}

            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button onClick={openAddModal} style={{ padding: '10px 20px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                    + Ekle ({shortcutMap.NEW_RECORD})
                </button>

                <button
                    onClick={() => openEditModal(selectedWarehouse)}
                    disabled={!selectedWarehouse}
                    style={{ padding: '10px 20px', backgroundColor: selectedWarehouse ? '#0f766e' : '#cbd5e1', color: selectedWarehouse ? '#ffffff' : '#64748b', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: selectedWarehouse ? 'pointer' : 'not-allowed' }}
                >
                    ✎ Düzenle ({shortcutMap.EDIT_RECORD})
                </button>

                <span style={{ fontSize: '12px', color: '#64748b', marginLeft: 'auto' }}>
                    Kısayollar: {shortcutMap.NEW_RECORD} (Yeni) • {shortcutMap.EDIT_RECORD} / Çift Tık / Sağ Tık (Düzenle) • {shortcutMap.SAVE_RECORD} (Kaydet) • {shortcutMap.CLOSE_MODAL} (Kapat)
                </span>
            </div>

            {contextMenu && (
                <div style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000, minWidth: '190px', overflow: 'hidden', textAlign: 'left' }}>
                    <button onClick={() => openEditModal(contextMenu.warehouse)} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '14px' }}>
                        ✎ Düzenle ({contextMenu.warehouse.code}) - {shortcutMap.EDIT_RECORD}
                    </button>
                    <button onClick={openAddModal} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', cursor: 'pointer', fontSize: '14px' }}>
                        + Yeni Depo Ekle ({shortcutMap.NEW_RECORD})
                    </button>
                </div>
            )}

            {isModalOpen && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
                    <div style={{ width: 'min(480px, 92vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', textAlign: 'left' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '16px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                            {editingId !== null ? `Depo Düzenle (ID: ${editingId})` : 'Yeni Depo Ekle'}
                        </h2>

                        <form ref={formRef} onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Depo Kodu *</label>
                                <input type="text" autoFocus value={formData.code} onChange={(e) => setFormData({ ...formData, code: e.target.value })} required style={inputStyle} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Depo Adı *</label>
                                <input type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required style={inputStyle} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Konum / Şehir</label>
                                <input type="text" value={formData.location} onChange={(e) => setFormData({ ...formData, location: e.target.value })} style={inputStyle} />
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
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Dış Sistem Referans Kodu</label>
                                <input type="text" value={formData.externalReferenceId} onChange={(e) => setFormData({ ...formData, externalReferenceId: e.target.value })} style={inputStyle} />
                            </div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', cursor: 'pointer', marginTop: '4px' }}>
                                <input type="checkbox" checked={formData.isActive} onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })} />
                                Depo Aktif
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

export default WarehousesPage;