import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../apiClient';
import ExcelExportButton from '../components/ExcelExportButton';
import { hasPermission } from '../auth/permissionAccess';

const API_URL = 'https://localhost:7027/api/finance-movements';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const emptyMovement = () => ({
  number: '',
  currentAccountId: '',
  cashDefinitionId: '',
  statusDefinitionId: '',
  documentTypeDefinitionId: '',
  movementDate: today(),
  movementTime: new Date().toTimeString().slice(0, 5),
  description: '',
  deliveredTo: '',
  deliveredAt: '',
  stoneWeight: '',
  isActive: true,
  lines: [],
});

const emptyLine = () => ({
  lineKind: 'financial',
  movementTypeDefinitionId: '',
  itemId: '',
  stoneItemId: '',
  warehouseId: '',
  inventoryDirection: '',
  affectsInventory: false,
  quantity: '1',
  unit: '',
  milyem: '1',
  unitPrice: '',
  stoneWeight: '',
  currencyCode: 'TRY',
  debit: '',
  credit: '',
  isCalculated: false,
  isCredit: false,
  isMatched: false,
  projectCode: '',
  description: '',
});

const errorText = (error) => error?.message || 'İşlem tamamlanamadı.';
const numberValue = (value) => (value === '' || value == null ? 0 : Number(value));
const amount = (value) => Number(value || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateOnly = (value) => (value ? String(value).slice(0, 10) : '');
const localDateTime = (date, time) => (date ? `${date}T${time || '00:00'}` : null);
const normalizedCurrency = (value) => (value?.toUpperCase() === 'HAS' ? 'ALTIN' : value?.toUpperCase());

function calculateLine(line) {
  if (!line.isCalculated) return numberValue(line.isCredit ? line.credit : line.debit);
  const quantity = numberValue(line.quantity);
  const unitPrice = numberValue(line.unitPrice);
  const stoneWeight = numberValue(line.stoneWeight);
  const netQuantity = quantity - (line.stoneItemId ? stoneWeight : 0);
  let calculated;
  if (line.lineKind === 'labor') {
    calculated = netQuantity * unitPrice * numberValue(line.milyem || 1);
  } else if (line.lineKind === 'stone-issue') {
    calculated = netQuantity * unitPrice * (line.isCredit ? numberValue(line.milyem || 1) : 1);
  } else {
    calculated = quantity * unitPrice;
  }
  return Math.round((calculated + Number.EPSILON) * 100) / 100;
}

function movementToForm(movement) {
  return {
    number: movement.number || '',
    currentAccountId: String(movement.currentAccountId || ''),
    cashDefinitionId: String(movement.cashDefinitionId || ''),
    statusDefinitionId: String(movement.statusDefinitionId || ''),
    documentTypeDefinitionId: String(movement.documentTypeDefinitionId || ''),
    movementDate: dateOnly(movement.movementDate),
    movementTime: movement.movementTime || '',
    description: movement.description || '',
    deliveredTo: movement.deliveredTo || '',
    deliveredAt: dateOnly(movement.deliveredAt),
    stoneWeight: movement.stoneWeight ?? '',
    isActive: movement.isActive,
    lines: (movement.lines || []).map((line) => ({
      lineKind: line.lineKind || 'financial',
      movementTypeDefinitionId: String(line.movementTypeDefinitionId || ''),
      itemId: String(line.itemId || ''),
      stoneItemId: String(line.stoneItemId || ''),
      warehouseId: String(line.warehouseId || ''),
      inventoryDirection: line.inventoryDirection == null ? '' : String(line.inventoryDirection),
      affectsInventory: Boolean(line.affectsInventory),
      inventoryDetailsRestricted: Boolean(line.inventoryDetailsRestricted),
      quantity: String(line.quantity ?? '1'),
      unit: line.unit || '',
      milyem: String(line.milyem ?? '1'),
      unitPrice: String(line.unitPrice ?? ''),
      stoneWeight: String(line.stoneWeight ?? ''),
      currencyCode: line.currencyCode || 'TRY',
      debit: String(line.debit ?? ''),
      credit: String(line.credit ?? ''),
      isCalculated: Boolean(line.isCalculated),
      isCredit: Boolean(line.isCredit),
      isMatched: Boolean(line.isMatched),
      projectCode: line.projectCode || '',
      description: line.description || '',
    })),
  };
}

function FormField({ label, children }) {
  return <label className="finance-field"><span>{label}</span>{children}</label>;
}

export default function FinanceMovementsPage() {
  const canCreate = hasPermission('finance.create');
  const canUpdate = hasPermission('finance.update');
  const canReadInventory = hasPermission('stock-movements.read');
  const canCreateInventory = hasPermission('stock-movements.create');
  const canManageInventory = canReadInventory && canCreateInventory;
  const [rows, setRows] = useState([]);
  const [lookups, setLookups] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyMovement);
  const [filter, setFilter] = useState('');
  const [balance, setBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [movementResponse, lookupResponse] = await Promise.all([
        apiFetch(`${API_URL}?includeInactive=true`),
        apiFetch(`${API_URL}/lookups`),
      ]);
      const [movementData, lookupData] = await Promise.all([movementResponse.json(), lookupResponse.json()]);
      if (!movementResponse.ok) throw new Error(movementData?.message || 'Finans hareketleri yüklenemedi.');
      if (!lookupResponse.ok) throw new Error(lookupData?.message || 'Finans tanımları yüklenemedi.');
      setError('');
      setRows(movementData);
      setLookups(lookupData);
      setSelected((previous) => previous ? movementData.find((row) => row.id === previous.id) || null : null);
    } catch (loadError) {
      setError(errorText(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timerId = window.setTimeout(loadData, 0);
    return () => window.clearTimeout(timerId);
  }, [loadData]);

  const visibleRows = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase('tr-TR');
    if (!query) return rows;
    return rows.filter((row) => [
      row.number,
      row.currentName,
      row.cashName,
      row.statusName,
      row.description,
    ].some((value) => String(value || '').toLocaleLowerCase('tr-TR').includes(query)));
  }, [filter, rows]);
  const definitions = lookups?.definitions || [];
  const cashDefinitions = definitions.filter((item) => item.kind === 'cash');
  const statusDefinitions = definitions.filter((item) => item.kind === 'status');
  const documentTypeDefinitions = definitions.filter((item) => item.kind === 'document-type');
  const movementTypes = definitions.filter((item) => item.kind === 'movement-type');
  const currencies = definitions.filter((item) => item.kind === 'currency');

  const openNew = () => {
    setSelected(null);
    setForm(emptyMovement());
    setBalance(null);
    setError('');
    setEditing(true);
  };

  const openEdit = (movement) => {
    setSelected(movement);
    setForm(movementToForm(movement));
    setBalance(null);
    setError('');
    setEditing(true);
    loadBalance(movement.currentAccountId, dateOnly(movement.movementDate), movement.id);
  };

  const updateForm = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const loadBalance = async (currentAccountId, asOfDate, movementId) => {
    if (!currentAccountId) {
      setBalance(null);
      return;
    }
    try {
      const params = new URLSearchParams({ asOfDate });
      if (movementId) params.set('excludeMovementId', movementId);
      const response = await apiFetch(`${API_URL}/balances/${currentAccountId}?${params}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data?.message || 'Cari bakiye alınamadı.');
      setBalance(data);
    } catch (balanceError) {
      setError(errorText(balanceError));
      setBalance(null);
    }
  };

  const addLine = () => updateForm('lines', [...form.lines, emptyLine()]);
  const updateLine = (index, field, value) => {
    const lines = form.lines.map((line, lineIndex) => lineIndex === index ? { ...line, [field]: value } : line);
    updateForm('lines', lines);
  };
  const removeLine = (index) => updateForm('lines', form.lines.filter((_, lineIndex) => lineIndex !== index));

  const onLineKindChange = (index, lineKind) => {
    const changes = { lineKind };
    if (lineKind === 'stock' || lineKind === 'stone-issue') {
      changes.affectsInventory = true;
      changes.isCalculated = true;
      if (lineKind === 'stone-issue') changes.inventoryDirection = '2';
    } else if (lineKind === 'labor') {
      changes.isCalculated = true;
    } else {
      changes.affectsInventory = false;
    }
    setForm((current) => ({
      ...current,
      lines: current.lines.map((existing, lineIndex) => lineIndex === index ? { ...existing, ...changes } : existing),
    }));
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        number: form.number.trim(),
        currentAccountId: Number(form.currentAccountId),
        cashDefinitionId: Number(form.cashDefinitionId),
        statusDefinitionId: form.statusDefinitionId ? Number(form.statusDefinitionId) : null,
        documentTypeDefinitionId: form.documentTypeDefinitionId ? Number(form.documentTypeDefinitionId) : null,
        movementDate: localDateTime(form.movementDate, form.movementTime),
        movementTime: form.movementTime || null,
        description: form.description.trim(),
        deliveredTo: form.deliveredTo.trim(),
        deliveredAt: form.deliveredAt ? `${form.deliveredAt}T00:00:00` : null,
        stoneWeight: numberValue(form.stoneWeight),
        isActive: form.isActive,
        lines: form.lines.map((line, index) => {
          const value = calculateLine(line);
          return {
            lineKind: line.lineKind,
            movementTypeDefinitionId: line.movementTypeDefinitionId ? Number(line.movementTypeDefinitionId) : null,
            itemId: line.itemId ? Number(line.itemId) : null,
            stoneItemId: line.stoneItemId ? Number(line.stoneItemId) : null,
            warehouseId: line.warehouseId ? Number(line.warehouseId) : null,
            inventoryDirection: line.inventoryDirection ? Number(line.inventoryDirection) : null,
            affectsInventory: Boolean(line.affectsInventory),
            quantity: numberValue(line.quantity),
            unit: line.unit.trim(),
            milyem: numberValue(line.milyem || 1),
            unitPrice: numberValue(line.unitPrice),
            stoneWeight: numberValue(line.stoneWeight),
            currencyCode: line.currencyCode.trim().toUpperCase(),
            debit: line.isCalculated ? (line.isCredit ? 0 : value) : numberValue(line.debit),
            credit: line.isCalculated ? (line.isCredit ? value : 0) : numberValue(line.credit),
            isCalculated: Boolean(line.isCalculated),
            isCredit: Boolean(line.isCredit),
            isMatched: Boolean(line.isMatched),
            projectCode: line.projectCode.trim(),
            description: line.description.trim(),
            sortOrder: index,
          };
        }),
      };
      const isExisting = Boolean(selected);
      const response = await apiFetch(isExisting ? `${API_URL}/${selected.id}` : API_URL, {
        method: isExisting ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.message || 'Finans hareketi kaydedilemedi.');
      setEditing(false);
      await loadData();
      setSelected(result);
    } catch (saveError) {
      setError(errorText(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="finance-page">
      <header className="finance-header">
        <div>
          <h1>Finans Hareketleri</h1>
          <p>Finans kayıtları, döviz bakiyeleri ve yetkili stok bağlantıları</p>
        </div>
        <div className="finance-actions">
          <ExcelExportButton
            data={visibleRows}
            columns={[
              { key: 'number', header: 'Hareket No', value: 'number' },
              { key: 'currentName', header: 'Cari', value: 'currentName' },
              { key: 'movementDate', header: 'Tarih', value: (row) => `${dateOnly(row.movementDate)} ${row.movementTime}` },
              { key: 'statusName', header: 'Durum', value: 'statusName' },
              { key: 'balanceUsd', header: 'USD Bakiye', value: 'balanceUsd' },
              { key: 'balanceHas', header: 'HAS Bakiye', value: 'balanceHas' },
            ]}
            rows={visibleRows}
            fileName="finans-hareketleri"
            permissionModule="finance"
          />
          {canCreate && <button className="finance-primary" onClick={openNew}>Yeni hareket</button>}
        </div>
      </header>

      {error && <div className="finance-error" role="alert">{error}</div>}
      <div className="finance-toolbar">
        <input aria-label="Finans hareketlerinde ara" placeholder="Hareket no, cari veya açıklama ara" value={filter} onChange={(event) => setFilter(event.target.value)} />
        <button onClick={() => { setLoading(true); loadData(); }} disabled={loading}>Yenile</button>
      </div>

      <div className="finance-table-wrap">
        <table className="finance-table">
          <thead><tr>
            <th>Hareket No</th><th>Tarih / Saat</th><th>Cari</th><th>Kasa</th><th>Durum</th><th>USD</th><th>HAS</th><th>Aktif</th><th></th>
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan="9">Yükleniyor...</td></tr> : visibleRows.length === 0 ? <tr><td colSpan="9">Kayıt bulunamadı.</td></tr> : visibleRows.map((row) => (
              <tr key={row.id} className={selected?.id === row.id ? 'is-selected' : ''} onClick={() => setSelected(row)}>
                <td>{row.number}</td>
                <td>{dateOnly(row.movementDate)} {row.movementTime}</td>
                <td>{row.currentName}</td><td>{row.cashName}</td><td>{row.statusName || '-'}</td>
                <td>{amount(row.balanceUsd)}</td><td>{amount(row.balanceHas)}</td><td>{row.isActive ? 'Evet' : 'Hayır'}</td>
                <td>{canUpdate && <button className="finance-link" disabled={row.lines?.some((line) => line.inventoryDetailsRestricted || (line.affectsInventory && !canManageInventory))} onClick={(event) => { event.stopPropagation(); openEdit(row); }}>Düzenle</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && !editing && (
        <section className="finance-detail">
          <div className="finance-detail-heading">
            <h2>{selected.number} — {selected.currentName}</h2>
            {canUpdate && !selected.lines?.some((line) => line.inventoryDetailsRestricted) && <button onClick={() => openEdit(selected)}>Düzenle</button>}
          </div>
          <p>{selected.description || 'Açıklama yok'} · {dateOnly(selected.movementDate)} {selected.movementTime}</p>
          {selected.lines?.some((line) => line.inventoryDetailsRestricted) && (
            <p className="finance-warning">Bu kayıtta stok hareketi var. Stok detayları için stok görüntüleme izni gerekir.</p>
          )}
          <div className="finance-summary">
            <span>USD bakiye <b>{amount(selected.balanceUsd)}</b></span>
            <span>HAS bakiye <b>{amount(selected.balanceHas)}</b></span>
          </div>
          <div className="finance-table-wrap">
            <table className="finance-table"><thead><tr><th>Tür</th><th>Malzeme</th><th>Miktar</th><th>Birim fiyat</th><th>Döviz</th><th>Borç</th><th>Alacak</th><th>Açıklama</th></tr></thead>
              <tbody>{(selected.lines || []).map((line) => <tr key={line.id}>
                <td>{line.lineKind}</td><td>{line.itemName || (line.inventoryDetailsRestricted ? 'Stok detayı kısıtlı' : '-')}</td>
                <td>{amount(line.quantity)} {line.unit}</td><td>{amount(line.unitPrice)}</td><td>{line.currencyCode}</td>
                <td>{amount(line.debit)}</td><td>{amount(line.credit)}</td><td>{line.description}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>
      )}

      {editing && (
        <div className="finance-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(false); }}>
          <form className="finance-modal" onSubmit={save}>
            <header><h2>{selected ? 'Finans hareketini düzenle' : 'Yeni finans hareketi'}</h2><button type="button" onClick={() => setEditing(false)} aria-label="Kapat">×</button></header>
            <div className="finance-form-grid">
              <FormField label="Hareket numarası"><input value={form.number} onChange={(event) => updateForm('number', event.target.value)} /></FormField>
              <FormField label="Cari"><select value={form.currentAccountId} onChange={(event) => { updateForm('currentAccountId', event.target.value); loadBalance(event.target.value, form.movementDate, selected?.id); }} required>
                <option value="">Cari seçin</option>{lookups?.currents?.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
              </select></FormField>
              <FormField label="Kasa"><select value={form.cashDefinitionId} onChange={(event) => updateForm('cashDefinitionId', event.target.value)} required>
                <option value="">Kasa seçin</option>{cashDefinitions.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
              </select></FormField>
              <FormField label="Durum"><select value={form.statusDefinitionId} onChange={(event) => updateForm('statusDefinitionId', event.target.value)}>
                <option value="">Seçilmedi</option>{statusDefinitions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></FormField>
              <FormField label="Belge türü"><select value={form.documentTypeDefinitionId} onChange={(event) => updateForm('documentTypeDefinitionId', event.target.value)}>
                <option value="">Seçilmedi</option>{documentTypeDefinitions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></FormField>
              <FormField label="Tarih"><input type="date" value={form.movementDate} onChange={(event) => { updateForm('movementDate', event.target.value); loadBalance(form.currentAccountId, event.target.value, selected?.id); }} required /></FormField>
              <FormField label="Saat"><input type="time" value={form.movementTime} onChange={(event) => updateForm('movementTime', event.target.value)} /></FormField>
              <FormField label="Taş ağırlığı"><input type="number" step="0.001" min="0" value={form.stoneWeight} onChange={(event) => updateForm('stoneWeight', event.target.value)} /></FormField>
              <FormField label="Teslim alan"><input value={form.deliveredTo} onChange={(event) => updateForm('deliveredTo', event.target.value)} /></FormField>
              <FormField label="Teslim tarihi"><input type="date" value={form.deliveredAt} onChange={(event) => updateForm('deliveredAt', event.target.value)} /></FormField>
              <FormField label="Açıklama"><input value={form.description} onChange={(event) => updateForm('description', event.target.value)} /></FormField>
              <label className="finance-check"><input type="checkbox" checked={form.isActive} onChange={(event) => updateForm('isActive', event.target.checked)} /> Aktif</label>
            </div>
            {balance && <div className="finance-summary finance-balance-preview">
              <span>Önceki TRY <b>{amount(balance.balanceTry)}</b></span><span>USD <b>{amount(balance.balanceUsd)}</b></span><span>HAS <b>{amount(balance.balanceHas)}</b></span>
            </div>}

            <div className="finance-lines-header"><h3>Hareket satırları</h3><button type="button" onClick={addLine}>Satır ekle</button></div>
            {form.lines.map((line, index) => {
              const calculatedAmount = calculateLine(line);
              const mayEditInventory = canManageInventory;
              return <div className="finance-line-card" key={`line-${index}`}>
                {line.inventoryDetailsRestricted && <p className="finance-warning">Bu stok satırını düzenlemek için stok görüntüleme ve oluşturma izinleri gerekir.</p>}
                <div className="finance-line-grid">
                  <FormField label="Satır türü"><select value={line.lineKind} onChange={(event) => onLineKindChange(index, event.target.value)}>
                    <option value="financial">Finans</option><option value="stock" disabled={!canManageInventory}>Stok</option><option value="labor">İşçilik</option><option value="stone-issue" disabled={!canManageInventory}>Taş çıkışı</option>
                  </select></FormField>
                  <FormField label="Hareket türü"><select value={line.movementTypeDefinitionId} onChange={(event) => updateLine(index, 'movementTypeDefinitionId', event.target.value)}>
                    <option value="">Seçilmedi</option>{movementTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select></FormField>
                  <FormField label="Malzeme / işçilik kartı"><select value={line.itemId} onChange={(event) => updateLine(index, 'itemId', event.target.value)}>
                    <option value="">Seçilmedi</option>{lookups?.items?.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
                  </select></FormField>
                  <FormField label="Miktar"><input type="number" step="0.001" value={line.quantity} onChange={(event) => updateLine(index, 'quantity', event.target.value)} /></FormField>
                  <FormField label="Birim"><input value={line.unit} onChange={(event) => updateLine(index, 'unit', event.target.value)} /></FormField>
                  <FormField label="Milyem"><input type="number" step="0.001" value={line.milyem} onChange={(event) => updateLine(index, 'milyem', event.target.value)} /></FormField>
                  <FormField label="Birim fiyat"><input type="number" step="0.0001" value={line.unitPrice} onChange={(event) => updateLine(index, 'unitPrice', event.target.value)} /></FormField>
                  <FormField label="Taş ağırlığı"><input type="number" step="0.001" value={line.stoneWeight} onChange={(event) => updateLine(index, 'stoneWeight', event.target.value)} /></FormField>
                  <FormField label="Döviz"><select value={line.currencyCode} onChange={(event) => updateLine(index, 'currencyCode', event.target.value)}>
                    {currencies.map((item) => <option key={item.id} value={item.code}>{item.code}</option>)}
                  </select></FormField>
                  <FormField label="Borç"><input type="number" step="0.01" value={line.isCalculated && !line.isCredit ? calculatedAmount : line.debit} disabled={line.isCalculated} onChange={(event) => updateLine(index, 'debit', event.target.value)} /></FormField>
                  <FormField label="Alacak"><input type="number" step="0.01" value={line.isCalculated && line.isCredit ? calculatedAmount : line.credit} disabled={line.isCalculated} onChange={(event) => updateLine(index, 'credit', event.target.value)} /></FormField>
                  <FormField label="Açıklama"><input value={line.description} onChange={(event) => updateLine(index, 'description', event.target.value)} /></FormField>
                  <FormField label="Proje"><input value={line.projectCode} onChange={(event) => updateLine(index, 'projectCode', event.target.value)} /></FormField>
                  <label className="finance-check"><input type="checkbox" checked={line.isCalculated} disabled={line.lineKind === 'financial'} onChange={(event) => updateLine(index, 'isCalculated', event.target.checked)} /> Otomatik hesapla</label>
                  <label className="finance-check"><input type="checkbox" checked={line.isCredit} onChange={(event) => updateLine(index, 'isCredit', event.target.checked)} /> Alacak yönü</label>
                  <label className="finance-check"><input type="checkbox" checked={line.isMatched} onChange={(event) => updateLine(index, 'isMatched', event.target.checked)} /> Eşleştirildi</label>
                  {line.affectsInventory && (
                    mayEditInventory ? <>
                      <FormField label="Depo"><select value={line.warehouseId} onChange={(event) => updateLine(index, 'warehouseId', event.target.value)}>
                        <option value="">Depo seçin</option>{lookups?.warehouses?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select></FormField>
                      <FormField label="Stok yönü"><select value={line.inventoryDirection} onChange={(event) => updateLine(index, 'inventoryDirection', event.target.value)}>
                        <option value="">Yön seçin</option><option value="1">Giriş</option><option value="2">Çıkış</option>
                      </select></FormField>
                      <FormField label="Taş stok kartı"><select value={line.stoneItemId} onChange={(event) => updateLine(index, 'stoneItemId', event.target.value)}>
                        <option value="">Seçilmedi</option>{lookups?.items?.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
                      </select></FormField>
                    </> : <p className="finance-warning">Stok alanlarını düzenlemek için stok görüntüleme ve oluşturma izinleri gerekir.</p>
                  )}
                  {!line.affectsInventory && canManageInventory && (
                    <label className="finance-check"><input type="checkbox" checked={line.affectsInventory} onChange={(event) => updateLine(index, 'affectsInventory', event.target.checked)} /> Stok hareketi oluştur</label>
                  )}
                </div>
                <div className="finance-line-footer">
                  <span>{normalizedCurrency(line.currencyCode)} satır tutarı: <b>{amount(calculatedAmount)}</b></span>
                  <button type="button" className="finance-link finance-danger" onClick={() => removeLine(index)} disabled={line.inventoryDetailsRestricted}>Satırı kaldır</button>
                </div>
              </div>;
            })}
            <footer className="finance-modal-footer">
              <button type="button" onClick={() => setEditing(false)}>Vazgeç</button>
              <button className="finance-primary" type="submit" disabled={saving || Boolean(form.lines.some((line) => line.inventoryDetailsRestricted || (line.affectsInventory && !canManageInventory)))}>{saving ? 'Kaydediliyor...' : 'Kaydet'}</button>
            </footer>
          </form>
        </div>
      )}

      <style>{`
        .finance-page{padding:24px;color:#243044}.finance-header,.finance-detail-heading,.finance-lines-header,.finance-modal>header,.finance-modal-footer,.finance-line-footer{display:flex;align-items:center;justify-content:space-between;gap:12px}
        .finance-header h1{margin:0 0 5px;font-size:24px}.finance-header p{margin:0;color:#6b7280}.finance-actions{display:flex;gap:10px;align-items:center}
        .finance-primary,.finance-toolbar button,.finance-detail button,.finance-lines-header button,.finance-modal-footer button,.finance-modal>header button{border:1px solid #cbd5e1;border-radius:6px;padding:8px 12px;background:white;cursor:pointer}
        .finance-primary{background:#1769aa;border-color:#1769aa;color:white}.finance-toolbar{display:flex;gap:10px;margin:20px 0}.finance-toolbar input{flex:1}
        .finance-page input,.finance-page select{min-width:0;border:1px solid #cbd5e1;border-radius:5px;padding:8px;background:white;color:#243044}
        .finance-table-wrap{overflow:auto;border:1px solid #e2e8f0;border-radius:8px}.finance-table{width:100%;border-collapse:collapse;white-space:nowrap}.finance-table th,.finance-table td{text-align:left;padding:10px 12px;border-bottom:1px solid #e2e8f0}.finance-table th{background:#f8fafc;font-size:12px;color:#536174}.finance-table tbody tr{cursor:pointer}.finance-table tbody tr:hover,.finance-table tbody tr.is-selected{background:#eff6ff}
        .finance-link{border:0;background:none;color:#1769aa;cursor:pointer}.finance-danger{color:#b42318!important}.finance-error,.finance-warning{padding:10px 12px;margin:12px 0;border-radius:6px;background:#fff2f0;color:#a5281b}.finance-detail{margin-top:20px;padding:16px;border:1px solid #e2e8f0;border-radius:8px}.finance-detail h2{margin:0}.finance-detail p{color:#64748b}
        .finance-summary{display:flex;gap:24px;flex-wrap:wrap;padding:12px 0}.finance-summary span{color:#64748b}.finance-summary b{margin-left:6px;color:#243044}
        .finance-modal-backdrop{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:20px;background:#0f172a88}.finance-modal{width:min(1120px,96vw);max-height:92vh;overflow:auto;background:white;border-radius:10px;padding:20px;box-shadow:0 16px 50px #0003}.finance-modal>header{position:sticky;top:-20px;background:white;padding:2px 0 14px;z-index:1}.finance-modal>header h2{margin:0}
        .finance-form-grid,.finance-line-grid{display:grid;grid-template-columns:repeat(4,minmax(130px,1fr));gap:12px}.finance-field{display:flex;flex-direction:column;gap:5px;font-size:12px;color:#475569}.finance-check{display:flex;align-items:center;gap:7px;font-size:13px;color:#475569}.finance-check input{min-width:auto}
        .finance-lines-header{margin-top:20px}.finance-lines-header h3{margin:0}.finance-line-card{margin:12px 0;padding:14px;border:1px solid #dbe3ec;border-radius:8px}.finance-line-footer{margin-top:12px;padding-top:10px;border-top:1px solid #e2e8f0;color:#475569}
        .finance-modal-footer{position:sticky;bottom:-20px;padding:14px 0 0;background:white;justify-content:flex-end}.finance-modal-footer button:disabled{opacity:.55;cursor:not-allowed}
        @media(max-width:800px){.finance-page{padding:14px}.finance-header{align-items:flex-start;flex-direction:column}.finance-form-grid,.finance-line-grid{grid-template-columns:repeat(2,minmax(120px,1fr))}}
      `}</style>
    </section>
  );
}
