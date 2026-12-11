import { Fragment, useEffect, useRef, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ExcelExportButton from '../components/ExcelExportButton';
import useTablePreferences from '../hooks/useTablePreferences';
const API_URL = 'https://localhost:7027/api/items';
const MOVEMENTS_BY_ITEM_URL = 'https://localhost:7027/api/itemmovements/by-item';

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
        setError('');
        setEditingId(null);
        setFormData(emptyForm);
        setIsModalOpen(true);
    };

    const openEditModal = (item) => {
        if (!item) return;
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
            const response = await fetch(API_URL);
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

    useEffect(() => {
        fetchItems();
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
                const res = await fetch(url);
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

            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!response.ok) throw new Error(isEdit ? 'Malzeme güncellenemedi.' : 'Malzeme kaydedilemedi.');

            setIsModalOpen(false);
            await fetchItems();
        } catch (err) {
            setError('İşlem hatası: ' + err.message);
        }
    };

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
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
                        rows={sortedItems}
                        fileName="Malzeme_Kartlari"
                        sheetName="Malzemeler"
                        columns={[
                            { key: 'id', header: 'ID', value: 'id' },
                            { key: 'code', header: 'Kod', value: 'code' },
                            { key: 'name', header: 'Malzeme Adı', value: 'name' },
                            { key: 'unit', header: 'Birim', value: 'unit' },
                            { key: 'category', header: 'Tür / Kategori', value: 'category' },
                            { key: 'totalStock', header: 'Toplam Stok', value: (item) => item.totalStock ?? 0 },
                            { key: 'minimumStockLevel', header: 'Kritik Sınır', value: 'minimumStockLevel' },
                            {
                                key: 'sourceType',
                                header: 'Kaynak',
                                value: (item) => SOURCE_LABELS[item.sourceType] || item.sourceType,
                            },
                            { key: 'externalReferenceId', header: 'Dış Ref', value: (item) => item.externalReferenceId || '-' },
                            { key: 'isActive', header: 'Durum', value: (item) => item.isActive ? 'Aktif' : 'Pasif' },
                        ]}
                    />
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
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    <SortableTh label="ID" sortKey="id" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} style={{ width: '65px' }} />
                                    <SortableTh label="Kod" sortKey="code" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} onResizeStart={(event) => resizeColumn(event, 'code')} style={{ width: `${columnWidths.code}px` }} />
                                    <SortableTh label="Malzeme Adı" sortKey="name" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} onResizeStart={(event) => resizeColumn(event, 'name')} style={{ width: `${columnWidths.name}px` }} />
                                    <SortableTh label="Birim" sortKey="unit" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} onResizeStart={(event) => resizeColumn(event, 'unit')} style={{ width: `${columnWidths.unit}px` }} />
                                    <SortableTh label="Tür / Kategori" sortKey="category" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} onResizeStart={(event) => resizeColumn(event, 'category')} style={{ width: `${columnWidths.category}px` }} />
                                    <SortableTh label="Toplam Stok" sortKey="totalStock" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} onResizeStart={(event) => resizeColumn(event, 'totalStock')} style={{ width: `${columnWidths.totalStock}px` }} />
                                    <SortableTh label="Kritik Sınır" sortKey="minimumStockLevel" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} onResizeStart={(event) => resizeColumn(event, 'minimumStockLevel')} style={{ width: `${columnWidths.minimumStockLevel}px` }} />
                                    <SortableTh label="Kaynak" sortKey="sourceType" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} onResizeStart={(event) => resizeColumn(event, 'sourceType')} style={{ width: `${columnWidths.sourceType}px` }} />
                                    <SortableTh label="Dış Ref" sortKey="externalReferenceId" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} onResizeStart={(event) => resizeColumn(event, 'externalReferenceId')} style={{ width: `${columnWidths.externalReferenceId}px` }} />
                                    <SortableTh label="Durum" sortKey="isActive" sortConfig={sortConfig} onSort={(k) => setSortConfig((p) => toggleSort(p, k))} style={{ width: '90px' }} />
                                </tr>
                                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="Ara" value={filters.id} onChange={(e) => handleFilterChange('id', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={filters.code} onChange={(e) => handleFilterChange('code', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={filters.name} onChange={(e) => handleFilterChange('name', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={filters.unit} onChange={(e) => handleFilterChange('unit', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={filters.category} onChange={(e) => handleFilterChange('category', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="Ara..." value={filters.totalStock} onChange={(e) => handleFilterChange('totalStock', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="Ara..." value={filters.minStock} onChange={(e) => handleFilterChange('minStock', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={filters.source} onChange={(e) => handleFilterChange('source', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={filters.externalRef} onChange={(e) => handleFilterChange('externalRef', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="Aktif/Pasif" value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)} /></th>
                                </tr>
                            </thead>
                            <tbody>
                                {pagedRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={10} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {items.length === 0
                                                ? `Henüz kayıtlı malzeme yok. Alttaki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun malzeme bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    pagedRows.map((item) => {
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
                                                    <td style={{ padding: '10px' }}>{item.id}</td>
                                                    <td style={{ padding: '10px', fontWeight: '600' }}>{item.code}</td>
                                                    <td style={{ padding: '10px' }}>{item.name}</td>
                                                    <td style={{ padding: '10px' }}>{item.unit}</td>
                                                    <td style={{ padding: '10px' }}>{item.category}</td>
                                                    <td style={{ padding: '10px', fontWeight: '700', color: isLow ? '#dc2626' : '#0f766e' }}>
                                                        {total} {item.unit}
                                                    </td>
                                                    <td style={{ padding: '10px' }}>{item.minimumStockLevel}</td>
                                                    <td style={{ padding: '10px' }}>{SOURCE_LABELS[item.sourceType] || item.sourceType}</td>
                                                    <td style={{ padding: '10px' }}>{item.externalReferenceId || '-'}</td>
                                                    <td style={{ padding: '10px' }}>
                                                        <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', backgroundColor: item.isActive ? '#dcfce7' : '#fee2e2', color: item.isActive ? '#166534' : '#991b1b' }}>
                                                            {item.isActive ? 'Aktif' : 'Pasif'}
                                                        </span>
                                                    </td>
                                                </tr>

                                                {/* Seçili Satırın Alt Detayı: Depo Dağılımı + Sayfalı & Sıralanabilir Hareketler */}
                                                {isSelected && (
                                                    <tr style={{ backgroundColor: '#f0f9ff', borderBottom: '2px solid #93c5fd' }}>
                                                        <td colSpan={10} style={{ padding: '14px 18px' }}>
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
                                                                                <SortableTh label="Fiş No" sortKey="documentNo" sortConfig={detailSortConfig} onSort={(k) => setDetailSortConfig((p) => toggleSort(p, k))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Tarih" sortKey="movementDate" sortConfig={detailSortConfig} onSort={(k) => setDetailSortConfig((p) => toggleSort(p, k))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Tür" sortKey="movementType" sortConfig={detailSortConfig} onSort={(k) => setDetailSortConfig((p) => toggleSort(p, k))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Depo" sortKey="warehouse" sortConfig={detailSortConfig} onSort={(k) => setDetailSortConfig((p) => toggleSort(p, k))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Miktar" sortKey="quantity" sortConfig={detailSortConfig} onSort={(k) => setDetailSortConfig((p) => toggleSort(p, k))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Birim Fiyat" sortKey="unitPrice" sortConfig={detailSortConfig} onSort={(k) => setDetailSortConfig((p) => toggleSort(p, k))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Tutar" sortKey="totalAmount" sortConfig={detailSortConfig} onSort={(k) => setDetailSortConfig((p) => toggleSort(p, k))} style={{ padding: '8px' }} />
                                                                                <SortableTh label="Açıklama" sortKey="description" sortConfig={detailSortConfig} onSort={(k) => setDetailSortConfig((p) => toggleSort(p, k))} style={{ padding: '8px' }} />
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
                    onClick={() => openEditModal(selectedItem)}
                    disabled={!selectedItem}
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
                    <button onClick={() => openEditModal(contextMenu.item)} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '14px' }}>
                        ✎ Düzenle ({contextMenu.item.code}) - {shortcutMap.EDIT_RECORD}
                    </button>
                    <button onClick={openAddModal} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', cursor: 'pointer', fontSize: '14px' }}>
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