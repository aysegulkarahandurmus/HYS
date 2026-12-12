import { apiFetch } from '../apiClient';
import { useState } from 'react';

const BASE_URL = 'https://localhost:7027/api/dataimport';

const TARGET_FIELDS = {
    warehouses: [
        { key: 'code', label: 'Depo Kodu', required: true, hints: ['depo kodu', 'kod', 'code'] },
        { key: 'name', label: 'Depo Adı', required: true, hints: ['depo adı', 'depo adi', 'ad', 'name'] },
        { key: 'location', label: 'Konum / Şehir', required: false, hints: ['konum', 'şehir', 'sehir', 'location', 'adres'] },
        { key: 'externalReferenceId', label: 'Dış Sistem Ref Kodu', required: false, hints: ['dış', 'dis', 'ref', 'erp'] },
        { key: 'isActive', label: 'Aktif (Evet/Hayır)', required: false, hints: ['aktif', 'durum', 'active'] },
    ],
    items: [
        { key: 'code', label: 'Malzeme Kodu', required: true, hints: ['malzeme kodu', 'stok kodu', 'kod', 'code'] },
        { key: 'name', label: 'Malzeme Adı', required: true, hints: ['malzeme adı', 'malzeme adi', 'stok adı', 'ad', 'name'] },
        { key: 'unit', label: 'Birim', required: false, hints: ['birim', 'unit', 'ölçü'] },
        { key: 'category', label: 'Tür / Kategori', required: false, hints: ['kategori', 'tür', 'tur', 'category'] },
        { key: 'minimumStockLevel', label: 'Kritik Stok Sınırı', required: false, hints: ['kritik', 'minimum', 'min'] },
        { key: 'externalReferenceId', label: 'Dış Sistem Ref Kodu', required: false, hints: ['dış', 'dis', 'ref', 'erp'] },
        { key: 'isActive', label: 'Aktif (Evet/Hayır)', required: false, hints: ['aktif', 'durum', 'active'] },
    ],
    movements: [
        { key: 'documentNo', label: 'Fiş / Belge No', required: false, hints: ['fiş', 'fis', 'belge', 'doc'] },
        { key: 'movementDate', label: 'Tarih', required: false, hints: ['tarih', 'date'] },
        { key: 'movementType', label: 'İşlem Türü (Giriş/Çıkış)', required: false, hints: ['tür', 'tur', 'işlem', 'islem', 'type'] },
        { key: 'warehouseCode', label: 'Depo Kodu', required: true, hints: ['depo'] },
        { key: 'itemCode', label: 'Malzeme Kodu', required: true, hints: ['malzeme', 'stok'] },
        { key: 'quantity', label: 'Miktar', required: true, hints: ['miktar', 'adet', 'qty', 'quantity'] },
        { key: 'unitPrice', label: 'Birim Fiyat', required: false, hints: ['fiyat', 'tutar', 'price'] },
        { key: 'description', label: 'Açıklama', required: false, hints: ['açıklama', 'aciklama', 'not', 'desc'] },
        { key: 'externalReferenceId', label: 'Dış Sistem Ref Kodu', required: false, hints: ['dış', 'dis', 'ref', 'erp'] },
    ],
};

function autoMapColumns(targetType, headers) {
    const fields = TARGET_FIELDS[targetType] || [];
    const map = {};
    const lowerHeaders = headers.map((h) => String(h || '').toLocaleLowerCase('tr-TR'));

    fields.forEach((f) => {
        const foundIdx = lowerHeaders.findIndex((h) => f.hints.some((hint) => h.includes(hint)));
        map[f.key] = foundIdx; // Eşleşmezse -1 kalır
    });

    return map;
}

function DataImportPage() {
    const [targetType, setTargetType] = useState('warehouses');
    const [selectedFile, setSelectedFile] = useState(null);
    const [preview, setPreview] = useState(null); // { headers, previewRows, totalRows }
    const [mapping, setMapping] = useState({});
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);

    const currentFields = TARGET_FIELDS[targetType] || [];

    const handleTargetChange = (newTarget) => {
        setTargetType(newTarget);
        setResult(null);
        setError('');
        if (preview?.headers) {
            setMapping(autoMapColumns(newTarget, preview.headers));
        }
    };

    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        setError('');
        setResult(null);
        if (!file) {
            setSelectedFile(null);
            setPreview(null);
            return;
        }

        setSelectedFile(file);
        const formData = new FormData();
        formData.append('file', file);

        try {
            setLoading(true);
            const res = await apiFetch(`${BASE_URL}/preview`, { method: 'POST', body: formData });
            if (!res.ok) throw new Error((await res.text()) || 'Dosya önizlenemedi.');
            const data = await res.json();
            setPreview(data);
            setMapping(autoMapColumns(targetType, data.headers));
        } catch (err) {
            setPreview(null);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleExecute = async () => {
        setError('');
        setResult(null);

        if (!selectedFile) {
            setError('Lütfen önce bir Excel (.xlsx) veya CSV (.csv) dosyası seçin.');
            return;
        }

        const missingRequired = currentFields.filter((f) => f.required && (mapping[f.key] === undefined || mapping[f.key] < 0));
        if (missingRequired.length > 0) {
            setError(`Lütfen zorunlu alanları eşleştirin: ${missingRequired.map((f) => f.label).join(', ')}`);
            return;
        }

        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('targetType', targetType);
        formData.append('mappingJson', JSON.stringify(mapping));

        try {
            setLoading(true);
            const res = await apiFetch(`${BASE_URL}/execute`, { method: 'POST', body: formData });
            if (!res.ok) throw new Error((await res.text()) || 'Aktarım başarısız.');
            setResult(await res.json());
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const boxStyle = {
        padding: '18px',
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '10px',
        marginBottom: '18px',
    };

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '20px' }}>
                <h2 style={{ margin: 0, fontSize: '20px' }}>📊 Parametrik Excel / CSV Toplu Veri Aktarımı</h2>
                <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#64748b' }}>
                    İster hazır şablonu indir, ister kendi Excel/CSV dosyanı yükleyip sütunları eşleştirerek MS SQL'e topluca aktar.
                </p>
            </div>

            {error && (
                <div style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '8px', fontSize: '14px' }}>
                    {error}
                </div>
            )}

            {/* 1. Hedef ve Örnek Şablon */}
            <div style={boxStyle}>
                <div style={{ fontWeight: '700', fontSize: '14px', marginBottom: '10px', color: '#0f172a' }}>
                    1. Adım: Verilerin Aktarılacağı HYS Tablosunu Seçin
                </div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <select
                        value={targetType}
                        onChange={(e) => handleTargetChange(e.target.value)}
                        style={{ padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#1e293b', minWidth: '250px', fontWeight: '600' }}
                    >
                        <option value="warehouses">Depo Tanımları</option>
                        <option value="items">Malzeme Kartları</option>
                        <option value="movements">Stok Hareketleri (Giriş / Çıkış)</option>
                    </select>

                    <a
                        href={`${BASE_URL}/template/${targetType}`}
                        style={{
                            padding: '9px 16px',
                            backgroundColor: '#0f766e',
                            color: '#ffffff',
                            borderRadius: '6px',
                            textDecoration: 'none',
                            fontSize: '13px',
                            fontWeight: '600',
                        }}
                    >
                        📥 Örnek Excel Şablonu İndir (.xlsx)
                    </a>
                </div>
            </div>

            {/* 2. Dosya Seçme */}
            <div style={boxStyle}>
                <div style={{ fontWeight: '700', fontSize: '14px', marginBottom: '10px', color: '#0f172a' }}>
                    2. Adım: Excel (.xlsx) veya CSV (.csv) Dosyanızı Seçin
                </div>
                <input
                    type="file"
                    accept=".xlsx,.csv,.txt"
                    onChange={handleFileChange}
                    style={{ fontSize: '14px' }}
                />
                {preview && (
                    <div style={{ marginTop: '8px', fontSize: '13px', color: '#0369a1' }}>
                        Dosyada toplam <strong>{preview.totalRows}</strong> veri satırı ve <strong>{preview.headers.length}</strong> sütun bulundu.
                    </div>
                )}
            </div>

            {/* 3. Sütun Eşleştirme ve Önizleme */}
            {preview && (
                <div style={boxStyle}>
                    <div style={{ fontWeight: '700', fontSize: '14px', marginBottom: '12px', color: '#0f172a' }}>
                        3. Adım: Sütun Eşleştirme (HYS Alanı ↔ Excel Sütunu)
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px', marginBottom: '18px' }}>
                        {currentFields.map((field) => (
                            <div key={field.key} style={{ backgroundColor: '#ffffff', padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '5px', color: field.required ? '#1e293b' : '#64748b' }}>
                                    {field.label} {field.required && <span style={{ color: '#dc2626' }}>*</span>}
                                </label>
                                <select
                                    value={mapping[field.key] ?? -1}
                                    onChange={(e) => setMapping({ ...mapping, [field.key]: Number(e.target.value) })}
                                    style={{ width: '100%', padding: '7px', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#1e293b', fontSize: '13px' }}
                                >
                                    <option value={-1}>-- Kullanma / Boş Bırak --</option>
                                    {preview.headers.map((h, idx) => (
                                        <option key={idx} value={idx}>Sütun {idx + 1}: {h}</option>
                                    ))}
                                </select>
                            </div>
                        ))}
                    </div>

                    {/* İlk 10 Satır Önizleme Tablosu */}
                    <div style={{ fontWeight: '600', fontSize: '13px', marginBottom: '8px', color: '#475569' }}>
                        Dosya Önizleme (İlk 10 Satır):
                    </div>
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {preview.headers.map((h, i) => (
                                        <th key={i} style={{ padding: '8px' }}>{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {preview.previewRows.map((row, rIdx) => (
                                    <tr key={rIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                        {preview.headers.map((_, cIdx) => (
                                            <td key={cIdx} style={{ padding: '7px 8px' }}>{row[cIdx] || '-'}</td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div style={{ marginTop: '16px' }}>
                        <button
                            type="button"
                            disabled={loading}
                            onClick={handleExecute}
                            style={{
                                padding: '11px 24px',
                                backgroundColor: loading ? '#94a3b8' : '#2563eb',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '6px',
                                fontWeight: '700',
                                fontSize: '14px',
                                cursor: loading ? 'not-allowed' : 'pointer',
                            }}
                        >
                            {loading ? 'Aktarılıyor...' : "🚀 MS SQL'e Aktarımı Başlat"}
                        </button>
                    </div>
                </div>
            )}

            {/* 4. Aktarım Raporu */}
            {result && (
                <div style={{ padding: '18px', backgroundColor: '#f0fdf4', border: '1px solid #86efac', borderRadius: '10px' }}>
                    <h3 style={{ marginTop: 0, marginBottom: '10px', color: '#166534' }}>✅ Aktarım Tamamlandı!</h3>
                    <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', fontSize: '14px', marginBottom: result.errors?.length ? '12px' : 0 }}>
                        <span>Yeni Eklenen: <strong style={{ color: '#166534' }}>{result.insertedCount}</strong></span>
                        <span>Güncellenen: <strong style={{ color: '#0369a1' }}>{result.updatedCount}</strong></span>
                        <span>Hatalı / Atlanan: <strong style={{ color: '#dc2626' }}>{result.errorCount}</strong></span>
                    </div>

                    {result.errors?.length > 0 && (
                        <div style={{ marginTop: '10px', padding: '10px', backgroundColor: '#fff1f2', borderRadius: '6px', color: '#991b1b', fontSize: '13px', maxHeight: '180px', overflowY: 'auto' }}>
                            <strong>Atlanan Satır Detayları:</strong>
                            <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                                {result.errors.map((err, i) => (
                                    <li key={i}>{err}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default DataImportPage;