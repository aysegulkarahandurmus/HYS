import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../apiClient';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import ExcelExportButton from '../components/ExcelExportButton';
import GroupedTableRows from '../components/GroupedTableRows';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { hasPermission } from '../auth/permissionAccess';
import useTableGrouping from '../hooks/useTableGrouping';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';

const API_URL = 'https://localhost:7027/api/work-orders';

const columns = [
    { key: 'number', label: 'İş Emri No', value: (row) => row.number },
    { key: 'title', label: 'Konu', value: (row) => row.title },
    { key: 'assetName', label: 'Varlık', value: (row) => row.asset?.name || 'Genel bakım' },
    { key: 'statusName', label: 'Durum', value: (row) => row.status?.name || '-' },
    { key: 'priorityName', label: 'Öncelik', value: (row) => row.priority?.name || '-' },
    { key: 'typeName', label: 'Tür', value: (row) => row.type?.name || '-' },
    { key: 'requestedAtUtc', label: 'Talep Tarihi', value: (row) => formatDate(row.requestedAtUtc) },
    { key: 'plannedEndAtUtc', label: 'Planlanan Bitiş', value: (row) => formatDate(row.plannedEndAtUtc) },
];

const emptyForm = {
    title: '',
    description: '',
    assetId: '',
    statusId: '',
    priorityId: '',
    typeId: '',
    workTypeId: '',
    waitingReasonId: '',
    requestedAtUtc: todayDateInput(),
    plannedStartAtUtc: '',
    plannedEndAtUtc: '',
};

function formatDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('tr-TR');
}

function asDateInput(value) {
    return value ? String(value).slice(0, 10) : '';
}

function todayDateInput() {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
}

function dateToUtc(value) {
    return value ? `${value}T00:00:00.000Z` : null;
}

async function getErrorMessage(response, fallback) {
    const body = await response.text();
    if (!body) return fallback;
    try {
        const parsed = JSON.parse(body);
        return typeof parsed === 'string' ? parsed : parsed.message || body;
    } catch {
        return body;
    }
}

async function fetchWorkOrderData() {
    const [ordersResponse, lookupsResponse] = await Promise.all([
        apiFetch(API_URL),
        apiFetch(`${API_URL}/lookups`),
    ]);
    if (!ordersResponse.ok) throw new Error(await getErrorMessage(ordersResponse, 'İş emirleri yüklenemedi.'));
    if (!lookupsResponse.ok) throw new Error(await getErrorMessage(lookupsResponse, 'İş emri seçim listeleri yüklenemedi.'));
    const [orders, lookups] = await Promise.all([ordersResponse.json(), lookupsResponse.json()]);
    return { orders, lookups };
}

function WorkOrdersPage() {
    const [orders, setOrders] = useState([]);
    const [lookups, setLookups] = useState({ definitions: [], assets: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: 'requestedAtUtc', direction: 'desc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [selectedId, setSelectedId] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState(emptyForm);
    const grouping = useTableGrouping('work-orders', columns.map((column) => column.key));
    const canCreate = hasPermission('work-orders.create');
    const canUpdate = hasPermission('work-orders.update');
    const canViewCosts = hasPermission('work-orders.cost.read');
    const canIssueMaterials = hasPermission('work-orders.material-issue');
    const statuses = lookups.definitions.filter((definition) => definition.kind === 'status');
    const selectedOrder = orders.find((order) => order.id === selectedId);
    const selectedAsset = lookups.assets.find((asset) => String(asset.id) === formData.assetId);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const result = await fetchWorkOrderData();
                if (!cancelled) {
                    setOrders(result.orders);
                    setLookups(result.lookups);
                }
            } catch (loadError) {
                if (!cancelled) setError(`İş emirleri yüklenemedi: ${loadError.message}`);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, []);

    const refresh = async () => {
        setLoading(true);
        setError('');
        try {
            const result = await fetchWorkOrderData();
            setOrders(result.orders);
            setLookups(result.lookups);
        } catch (loadError) {
            setError(`İş emirleri yüklenemedi: ${loadError.message}`);
        } finally {
            setLoading(false);
        }
    };

    const filteredRows = useMemo(() => {
        const needle = filter.trim().toLocaleLowerCase('tr-TR');
        if (!needle) return orders;
        return orders.filter((order) => [
            order.number,
            order.title,
            order.asset?.code,
            order.asset?.name,
            order.asset?.code,
            order.asset?.plateNumber,
            order.asset?.chassisNumber,
            order.status?.name,
            order.priority?.name,
            order.type?.name,
        ].some((value) => String(value || '').toLocaleLowerCase('tr-TR').includes(needle)));
    }, [filter, orders]);

    const sortedRows = useMemo(
        () => sortRows(filteredRows, sortConfig, (row, key) => {
            if (key === 'assetName') return row.asset?.name || '';
            if (key === 'statusName') return row.status?.name || '';
            if (key === 'priorityName') return row.priority?.name || '';
            if (key === 'typeName') return row.type?.name || '';
            return row[key];
        }),
        [filteredRows, sortConfig]
    );
    const pagination = paginateRows(sortedRows, page, pageSize);
    const grouped = hasPermission('work-orders.report') && grouping.groupKeys.length > 0;
    const tableRows = grouped ? sortedRows : pagination.pagedRows;
    const hasStatusDefinitions = statuses.length > 0;

    const openNew = () => {
        if (!canCreate) return;
        setError('');
        setEditingId(null);
        setFormData({ ...emptyForm, requestedAtUtc: todayDateInput() });
        setIsModalOpen(true);
    };

    const openEdit = (order) => {
        if (!order || !canUpdate) return;
        setError('');
        setEditingId(order.id);
        setFormData({
            title: order.title || '',
            description: order.description || '',
            assetId: order.assetId ? String(order.assetId) : '',
            statusId: String(order.statusId),
            priorityId: order.priorityId ? String(order.priorityId) : '',
            typeId: order.typeId ? String(order.typeId) : '',
            workTypeId: order.workTypeId ? String(order.workTypeId) : '',
            waitingReasonId: order.waitingReasonId ? String(order.waitingReasonId) : '',
            requestedAtUtc: asDateInput(order.requestedAtUtc),
            plannedStartAtUtc: asDateInput(order.plannedStartAtUtc),
            plannedEndAtUtc: asDateInput(order.plannedEndAtUtc),
        });
        setIsModalOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        const isEdit = editingId !== null;
        if (isEdit ? !canUpdate : !canCreate) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }
        setError('');
        const payload = {
            ...formData,
            assetId: formData.assetId ? Number(formData.assetId) : null,
            statusId: Number(formData.statusId),
            priorityId: formData.priorityId ? Number(formData.priorityId) : null,
            typeId: formData.typeId ? Number(formData.typeId) : null,
            workTypeId: formData.workTypeId ? Number(formData.workTypeId) : null,
            waitingReasonId: formData.waitingReasonId ? Number(formData.waitingReasonId) : null,
            requestedAtUtc: dateToUtc(formData.requestedAtUtc),
            plannedStartAtUtc: dateToUtc(formData.plannedStartAtUtc),
            plannedEndAtUtc: dateToUtc(formData.plannedEndAtUtc),
        };
        try {
            const response = await apiFetch(isEdit ? `${API_URL}/${editingId}` : API_URL, {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'İş emri kaydedilemedi.'));
            const saved = await response.json();
            setOrders((current) => {
                const next = isEdit
                    ? current.map((order) => order.id === saved.id ? saved : order)
                    : [saved, ...current];
                return next.sort((left, right) => new Date(right.requestedAtUtc) - new Date(left.requestedAtUtc));
            });
            setSelectedId(saved.id);
            setIsModalOpen(false);
        } catch (saveError) {
            setError(saveError.message);
        }
    };

    const updateForm = (field, value) => setFormData((current) => ({ ...current, [field]: value }));
    const definitionsOf = (kind) => lookups.definitions.filter((definition) => definition.kind === kind);
    const groups = [
        { key: 'assetName', label: 'Varlık' },
        { key: 'statusName', label: 'Durum' },
        { key: 'priorityName', label: 'Öncelik' },
        { key: 'typeName', label: 'Tür' },
    ];

    return (
        <div style={{ padding: '24px 32px', minHeight: 'calc(100vh - 58px)', backgroundColor: '#ffffff', color: '#1e293b', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px' }}>İş Emirleri</h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <ExcelExportButton
                        permissionModule="work-orders"
                        rows={sortedRows}
                        fileName="Is_Emirleri"
                        sheetName="İş Emirleri"
                        columns={columns.map((column) => ({ key: column.key, header: column.label, value: column.value }))}
                    />
                    <span style={{ fontSize: '13px', color: '#64748b' }}>
                        Filtrelenen: <strong>{pagination.totalCount}</strong> / Toplam: <strong>{orders.length}</strong>
                    </span>
                </div>
            </div>

            {error && <div role="alert" style={{ padding: '12px', marginBottom: '16px' }}>{error}</div>}
            {!hasStatusDefinitions && !loading && (
                <div role="status" style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fef3c7', color: '#92400e' }}>
                    İş emri oluşturmadan önce Bakım Yönetimi &gt; Tanımlar &gt; İş Emri Durumları listesini tanımlayın.
                </div>
            )}
            {canViewCosts && (
                <div role="status" style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#eff6ff', color: '#1e40af' }}>
                    Maliyet görünüm yetkiniz etkin. Maliyet hesabı, malzeme ve işçilik bağlantıları tamamlandığında burada gösterilecektir.
                </div>
            )}
            {canIssueMaterials && (
                <div role="status" style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#f8fafc', color: '#475569' }}>
                    İş emrinden malzeme çıkışı yetkiniz etkin. Stok düşüm işlemi sonraki aşamada eklenecektir.
                </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '10px' }}>
                <input
                    type="search"
                    aria-label="İş emirlerinde ara"
                    placeholder="İş emri no, konu, demirbaş veya durum ara..."
                    value={filter}
                    onChange={(event) => { setFilter(event.target.value); setPage(1); }}
                    style={{ width: 'min(460px, 100%)', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
                <button type="button" onClick={refresh} disabled={loading} style={{ padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff', color: '#334155', cursor: loading ? 'wait' : 'pointer' }}>
                    Yenile
                </button>
            </div>

            {!loading && (
                <>
                    <ColumnGroupingBar
                        permissionModule="work-orders"
                        columns={groups}
                        groupKeys={grouping.groupKeys}
                        setGroupKeys={grouping.setGroupKeys}
                    />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: '100%', minWidth: '980px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {columns.map((column) => (
                                        <SortableTh
                                            key={column.key}
                                            label={column.label}
                                            sortKey={column.key}
                                            sortConfig={sortConfig}
                                            onSort={(key, event) => setSortConfig((current) => toggleSort(current, key, event.shiftKey))}
                                        />
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {tableRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={columns.length} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {orders.length === 0 ? 'Henüz iş emri yok.' : 'Arama kriterine uygun iş emri bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={tableRows}
                                        groupKeys={grouped ? grouping.groupKeys : []}
                                        columns={groups}
                                        getGroupValue={(row, key) => {
                                            if (key === 'assetName') return row.asset?.name || 'Genel bakım';
                                            if (key === 'statusName') return row.status?.name || '-';
                                            if (key === 'priorityName') return row.priority?.name || '-';
                                            return row.type?.name || '-';
                                        }}
                                        colSpan={columns.length}
                                        renderRow={(order) => (
                                            <tr
                                                key={order.id}
                                                onClick={() => setSelectedId(order.id === selectedId ? null : order.id)}
                                                onDoubleClick={() => openEdit(order)}
                                                style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: order.id === selectedId ? '#dbeafe' : '#ffffff', cursor: 'pointer' }}
                                            >
                                                {columns.map((column) => (
                                                    <td key={column.key} style={{ padding: '10px', fontWeight: column.key === 'number' ? 600 : 400 }}>
                                                        {column.key === 'statusName'
                                                            ? <span style={{ padding: '2px 8px', borderRadius: '999px', backgroundColor: '#dbeafe', color: '#1e40af', fontSize: '12px' }}>{column.value(order)}</span>
                                                            : column.value(order)}
                                                    </td>
                                                ))}
                                            </tr>
                                        )}
                                    />
                                )}
                            </tbody>
                        </table>
                    </div>
                    {!grouped && (
                        <PaginationBar
                            page={pagination.safePage}
                            totalPages={pagination.totalPages}
                            totalCount={pagination.totalCount}
                            pageSize={pagination.safeSize}
                            onPageChange={setPage}
                            onPageSizeChange={setPageSize}
                        />
                    )}
                </>
            )}
            {loading && <p style={{ color: '#64748b' }}>İş emirleri yükleniyor...</p>}

            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', flexWrap: 'wrap' }}>
                <button type="button" disabled={!canCreate || !hasStatusDefinitions} onClick={openNew} style={{ padding: '10px 20px', backgroundColor: '#2563eb', color: '#ffffff', border: 0, borderRadius: '6px', fontWeight: 600, cursor: canCreate && hasStatusDefinitions ? 'pointer' : 'not-allowed' }}>
                    + Yeni İş Emri
                </button>
                <button type="button" disabled={!selectedOrder || !canUpdate} onClick={() => openEdit(selectedOrder)} style={{ padding: '10px 20px', backgroundColor: selectedOrder && canUpdate ? '#0f766e' : '#cbd5e1', color: selectedOrder && canUpdate ? '#ffffff' : '#64748b', border: 0, borderRadius: '6px', fontWeight: 600, cursor: selectedOrder && canUpdate ? 'pointer' : 'not-allowed' }}>
                    Düzenle
                </button>
            </div>

            {isModalOpen && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px', backgroundColor: 'rgba(15, 23, 42, 0.5)' }}>
                    <div style={{ width: 'min(680px, 96vw)', maxHeight: '94vh', overflowY: 'auto', padding: '24px', borderRadius: '12px', backgroundColor: '#ffffff', color: '#1e293b', boxShadow: '0 12px 32px rgba(0,0,0,0.2)' }}>
                        <h2 style={{ margin: '0 0 16px', paddingBottom: '10px', borderBottom: '1px solid #e2e8f0', fontSize: '18px' }}>
                            {editingId ? `İş Emri Düzenle (${orders.find((order) => order.id === editingId)?.number})` : 'Yeni İş Emri'}
                        </h2>
                        <form onSubmit={save} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
                            <label style={{ gridColumn: '1 / -1', fontSize: '13px', fontWeight: 600 }}>
                                Konu *
                                <input required maxLength={150} value={formData.title} onChange={(event) => updateForm('title', event.target.value)} style={fieldStyle} />
                            </label>
                            <SelectField label="Durum *" required value={formData.statusId} onChange={(value) => updateForm('statusId', value)} options={statuses} />
                            <SelectField label="Öncelik" value={formData.priorityId} onChange={(value) => updateForm('priorityId', value)} options={definitionsOf('priority')} />
                            <SelectField label="İş Emri Türü" value={formData.typeId} onChange={(value) => updateForm('typeId', value)} options={definitionsOf('type')} />
                            <SelectField label="İş Tipi" value={formData.workTypeId} onChange={(value) => updateForm('workTypeId', value)} options={definitionsOf('work-type')} />
                            <SelectField label="Bekleme Nedeni" value={formData.waitingReasonId} onChange={(value) => updateForm('waitingReasonId', value)} options={definitionsOf('waiting-reason')} />
                            <SelectField label="Varlık" value={formData.assetId} onChange={(value) => updateForm('assetId', value)} options={lookups.assets.map((asset) => ({ id: asset.id, name: `${asset.code} - ${asset.name}${asset.plateNumber ? ` (${asset.plateNumber})` : ''}` }))} />
                            {selectedAsset && (
                                <div style={{ gridColumn: '1 / -1', padding: '12px', border: '1px solid #cbd5e1', borderRadius: '8px', backgroundColor: '#f8fafc' }}>
                                    <strong style={{ display: 'block', marginBottom: '8px', fontSize: '13px' }}>Varlık Bilgileri</strong>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px 14px', fontSize: '12px', color: '#475569' }}>
                                        {[
                                            ['Kategori', selectedAsset.category],
                                            ['Marka / Model', [selectedAsset.brand, selectedAsset.model].filter(Boolean).join(' / ')],
                                            ['Kapı / Plaka No', selectedAsset.plateNumber],
                                            ['Şase No', selectedAsset.chassisNumber],
                                            ['Motor No', selectedAsset.engineNumber],
                                            ['Seri No', selectedAsset.serialNumber],
                                            ['Renk', selectedAsset.color],
                                            ['Araç Sahibi', selectedAsset.ownerName],
                                            ['Sorumlu', selectedAsset.responsibleName],
                                            ['Telefon', selectedAsset.responsiblePhone],
                                        ].filter(([, value]) => value).map(([label, value]) => (
                                            <div key={label}><span style={{ color: '#64748b' }}>{label}: </span><strong>{value}</strong></div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <DateField label="Talep Tarihi *" required value={formData.requestedAtUtc} onChange={(value) => updateForm('requestedAtUtc', value)} />
                            <DateField label="Planlanan Başlangıç" value={formData.plannedStartAtUtc} onChange={(value) => updateForm('plannedStartAtUtc', value)} />
                            <DateField label="Planlanan Bitiş" value={formData.plannedEndAtUtc} onChange={(value) => updateForm('plannedEndAtUtc', value)} />
                            <label style={{ gridColumn: '1 / -1', fontSize: '13px', fontWeight: 600 }}>
                                Açıklama
                                <textarea maxLength={2000} rows={4} value={formData.description} onChange={(event) => updateForm('description', event.target.value)} style={{ ...fieldStyle, resize: 'vertical' }} />
                            </label>
                            {canViewCosts && (
                                <div style={{ gridColumn: '1 / -1', padding: '10px', borderRadius: '7px', backgroundColor: '#eff6ff', color: '#1e40af', fontSize: '13px' }}>
                                    Maliyet alanı bu izne bağlıdır; hesaplama malzeme ve işçilik bağlantıları tamamlandığında etkinleşecektir.
                                </div>
                            )}
                            {error && <div role="alert" style={{ gridColumn: '1 / -1', padding: '10px' }}>{error}</div>}
                            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                <button type="button" onClick={() => setIsModalOpen(false)} style={{ padding: '9px 14px', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#f1f5f9', color: '#334155', cursor: 'pointer' }}>İptal</button>
                                <button type="submit" style={{ padding: '9px 18px', border: 0, borderRadius: '6px', backgroundColor: '#2563eb', color: '#ffffff', fontWeight: 600, cursor: 'pointer' }}>Kaydet</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

const fieldStyle = {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    marginTop: '5px',
    padding: '8px',
    border: '1px solid #cbd5e1',
    borderRadius: '6px',
    backgroundColor: '#ffffff',
    color: '#1e293b',
    font: 'inherit',
};

function SelectField({ label, value, onChange, options, required = false }) {
    return (
        <label style={{ fontSize: '13px', fontWeight: 600 }}>
            {label}
            <select required={required} value={value} onChange={(event) => onChange(event.target.value)} style={fieldStyle}>
                {!required && <option value="">Seçilmedi</option>}
                {options.map((option) => <option key={option.id} value={option.id}>{option.code ? `${option.code} - ` : ''}{option.name}</option>)}
            </select>
        </label>
    );
}

function DateField({ label, value, onChange, required = false }) {
    return (
        <label style={{ fontSize: '13px', fontWeight: 600 }}>
            {label}
            <input type="date" required={required} value={value} onChange={(event) => onChange(event.target.value)} style={fieldStyle} />
        </label>
    );
}

export default WorkOrdersPage;
