import { useEffect, useRef, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';

const MOVEMENTS_URL = 'https://localhost:7027/api/itemmovements';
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

    const [balSort, setBalSort] = useState({ key: null, direction: 'asc' });
    const [balPage, setBalPage] = useState(1);
    const [balPageSize, setBalPageSize] = useState(10);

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

    const openAddModal = () => {
        setError('');
        setModalError('');
        if (activeWarehouses.length === 0 || activeItems.length === 0) {
            setError('Stok hareketi girmek için önce en az 1 aktif Depo ve 1 aktif Malzeme Kartı tanımlamalısın.');
            return;
        }
        setEditingId(null);
        setFormData({
            documentNo: '', movementDate: todayStr(), movementType: 1,
            warehouseId: activeWarehouses[0].id, itemId: activeItems[0].id,
            quantity: '', unitPrice: 0, description: '', sourceType: 1, externalReferenceId: '',
        });
        setIsModalOpen(true);
    };

    const openEditModal = (mov) => {
        if (!mov) return;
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
    }, [isModalOpen, isShortcutModalOpen, selectedMovement, contextMenu, shortcutMap, viewMode, activeWarehouses.length, activeItems.length]);

    const fetchAll = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);

        try {
            setLoading(true);
            setError('');
            const [movRes, balRes, whRes, itRes] = await Promise.all([
                fetch(MOVEMENTS_URL),
                fetch(BALANCES_URL),
                fetch(WAREHOUSES_URL),
                fetch(ITEMS_URL),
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

    useEffect(() => {
        fetchAll();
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

            const response = await fetch(url, {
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
                    </div>
                </div>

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
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    <SortableTh label="ID" sortKey="id" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} style={{ width: '55px' }} />
                                    <SortableTh label="Fiş No" sortKey="documentNo" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Tarih" sortKey="movementDate" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Tür" sortKey="movementType" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Depo" sortKey="warehouse" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Malzeme" sortKey="item" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Miktar" sortKey="quantity" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Birim Fiyat" sortKey="unitPrice" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Tutar" sortKey="totalAmount" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Kaynak" sortKey="sourceType" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Açıklama" sortKey="description" sortConfig={movSort} onSort={(k) => setMovSort((p) => toggleSort(p, k))} />
                                </tr>
                                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="Ara" value={movFilters.id} onChange={(e) => handleMovFilter('id', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={movFilters.documentNo} onChange={(e) => handleMovFilter('documentNo', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="YYYY-AA-GG" value={movFilters.date} onChange={(e) => handleMovFilter('date', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="Giriş/Çıkış" value={movFilters.type} onChange={(e) => handleMovFilter('type', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={movFilters.warehouse} onChange={(e) => handleMovFilter('warehouse', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={movFilters.item} onChange={(e) => handleMovFilter('item', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="Ara" value={movFilters.quantity} onChange={(e) => handleMovFilter('quantity', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="Ara" value={movFilters.unitPrice} onChange={(e) => handleMovFilter('unitPrice', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={movFilters.source} onChange={(e) => handleMovFilter('source', e.target.value)} /></th>
                                    <th style={{ padding: '5px' }}><input style={filterInputStyle} placeholder="İçerir..." value={movFilters.description} onChange={(e) => handleMovFilter('description', e.target.value)} /></th>
                                </tr>
                            </thead>
                            <tbody>
                                {movPaging.pagedRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={11} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {movements.length === 0
                                                ? `Henüz stok hareketi yok. Alttaki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun hareket bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    movPaging.pagedRows.map((m) => {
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
                                                <td style={{ padding: '9px' }}>{m.id}</td>
                                                <td style={{ padding: '9px', fontWeight: '600' }}>{m.documentNo}</td>
                                                <td style={{ padding: '9px' }}>{String(m.movementDate || '').slice(0, 10)}</td>
                                                <td style={{ padding: '9px' }}>
                                                    <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', backgroundColor: isIn ? '#dcfce7' : '#fee2e2', color: isIn ? '#166534' : '#991b1b' }}>
                                                        {isIn ? '+ Giriş' : '- Çıkış'}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '9px' }}>{m.warehouseCode} - {m.warehouseName}</td>
                                                <td style={{ padding: '9px' }}>{m.itemCode} - {m.itemName}</td>
                                                <td style={{ padding: '9px', fontWeight: '600' }}>{m.quantity} {m.itemUnit}</td>
                                                <td style={{ padding: '9px' }}>{Number(m.unitPrice).toFixed(2)}</td>
                                                <td style={{ padding: '9px' }}>{Number(m.totalAmount).toFixed(2)}</td>
                                                <td style={{ padding: '9px' }}>{SOURCE_LABELS[m.sourceType] || m.sourceType}</td>
                                                <td style={{ padding: '9px' }}>{m.description || '-'}</td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    <PaginationBar
                        page={movPaging.safePage}
                        totalPages={movPaging.totalPages}
                        totalCount={movPaging.totalCount}
                        pageSize={movPaging.safeSize}
                        onPageChange={setMovPage}
                        onPageSizeChange={setMovPageSize}
                    />
                </>
            ) : (
                <>
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    <SortableTh label="Depo" sortKey="warehouse" sortConfig={balSort} onSort={(k) => setBalSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Malzeme" sortKey="item" sortConfig={balSort} onSort={(k) => setBalSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Birim" sortKey="itemUnit" sortConfig={balSort} onSort={(k) => setBalSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Toplam Giriş" sortKey="totalIn" sortConfig={balSort} onSort={(k) => setBalSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Toplam Çıkış" sortKey="totalOut" sortConfig={balSort} onSort={(k) => setBalSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Mevcut Stok" sortKey="currentStock" sortConfig={balSort} onSort={(k) => setBalSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Kritik Sınır" sortKey="minimumStockLevel" sortConfig={balSort} onSort={(k) => setBalSort((p) => toggleSort(p, k))} />
                                    <SortableTh label="Durum" sortKey="status" sortConfig={balSort} onSort={(k) => setBalSort((p) => toggleSort(p, k))} />
                                </tr>
                                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                                    <th style={{ padding: '6px' }}><input style={filterInputStyle} placeholder="İçerir..." value={balFilters.warehouse} onChange={(e) => handleBalFilter('warehouse', e.target.value)} /></th>
                                    <th style={{ padding: '6px' }}><input style={filterInputStyle} placeholder="İçerir..." value={balFilters.item} onChange={(e) => handleBalFilter('item', e.target.value)} /></th>
                                    <th style={{ padding: '6px' }}><input style={filterInputStyle} placeholder="Birim..." value={balFilters.unit} onChange={(e) => handleBalFilter('unit', e.target.value)} /></th>
                                    <th style={{ padding: '6px' }}></th>
                                    <th style={{ padding: '6px' }}></th>
                                    <th style={{ padding: '6px' }}></th>
                                    <th style={{ padding: '6px' }}></th>
                                    <th style={{ padding: '6px' }}><input style={filterInputStyle} placeholder="Kritik/Normal" value={balFilters.status} onChange={(e) => handleBalFilter('status', e.target.value)} /></th>
                                </tr>
                            </thead>
                            <tbody>
                                {balPaging.pagedRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            Henüz stok bakiyesi oluşmadı. Önce bir stok giriş hareketi ekle.
                                        </td>
                                    </tr>
                                ) : (
                                    balPaging.pagedRows.map((b) => (
                                        <tr key={`${b.warehouseId}-${b.itemId}`} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: b.isBelowMinimum ? '#fffbeb' : '#ffffff' }}>
                                            <td style={{ padding: '10px', fontWeight: '600' }}>{b.warehouseCode} - {b.warehouseName}</td>
                                            <td style={{ padding: '10px' }}>{b.itemCode} - {b.itemName}</td>
                                            <td style={{ padding: '10px' }}>{b.itemUnit}</td>
                                            <td style={{ padding: '10px', color: '#166534' }}>+{b.totalIn}</td>
                                            <td style={{ padding: '10px', color: '#991b1b' }}>-{b.totalOut}</td>
                                            <td style={{ padding: '10px', fontWeight: '700', fontSize: '15px' }}>{b.currentStock}</td>
                                            <td style={{ padding: '10px', color: '#64748b' }}>{b.minimumStockLevel}</td>
                                            <td style={{ padding: '10px' }}>
                                                <span style={{ padding: '3px 9px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', backgroundColor: b.isBelowMinimum ? '#fee2e2' : '#dcfce7', color: b.isBelowMinimum ? '#991b1b' : '#166534' }}>
                                                    {b.isBelowMinimum ? '⚠ Kritik Stok' : 'Normal'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    <PaginationBar
                        page={balPaging.safePage}
                        totalPages={balPaging.totalPages}
                        totalCount={balPaging.totalCount}
                        pageSize={balPaging.safeSize}
                        onPageChange={setBalPage}
                        onPageSizeChange={setBalPageSize}
                    />
                </>
            )}

            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button onClick={openAddModal} style={{ padding: '10px 20px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                    + Ekle ({shortcutMap.NEW_RECORD})
                </button>

                {viewMode === 'movements' && (
                    <button
                        onClick={() => openEditModal(selectedMovement)}
                        disabled={!selectedMovement}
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
                    <button onClick={() => openEditModal(contextMenu.mov)} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '14px' }}>
                        ✎ Düzenle ({contextMenu.mov.documentNo}) - {shortcutMap.EDIT_RECORD}
                    </button>
                    <button onClick={openAddModal} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', cursor: 'pointer', fontSize: '14px' }}>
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