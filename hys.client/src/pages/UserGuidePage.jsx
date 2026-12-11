import { useMemo, useState } from 'react';
import guideEntries from '../data/userGuide.json';

const normalize = (value) => String(value ?? '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i');

function UserGuidePage({ onNavigate }) {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('Tümü');
    const [openEntries, setOpenEntries] = useState(() => new Set());

    const categories = useMemo(
        () => ['Tümü', ...new Set(guideEntries.map((entry) => entry.category))],
        []
    );

    const results = useMemo(() => {
        const searchText = normalize(query.trim());
        return guideEntries.filter((entry) => {
            if (category !== 'Tümü' && entry.category !== category) return false;
            if (!searchText) return true;
            const haystack = normalize([
                entry.title,
                entry.category,
                entry.summary,
                ...(entry.steps || []),
                ...(entry.keywords || []),
            ].join(' '));
            return haystack.includes(searchText);
        });
    }, [query, category]);

    const toggleEntry = (id) => setOpenEntries((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
    });

    const downloadAiSource = () => {
        const blob = new Blob([JSON.stringify(guideEntries, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'HYS_Kullanim_Kilavuzu_AI_Kaynagi.json';
        link.click();
        URL.revokeObjectURL(url);
    };

    const buttonStyle = {
        padding: '8px 12px',
        border: '1px solid #cbd5e1',
        borderRadius: '6px',
        background: '#fff',
        color: '#334155',
        cursor: 'pointer',
        fontSize: '13px',
        fontWeight: 600,
    };

    return (
        <div style={{ minHeight: 'calc(100vh - 56px)', padding: '28px min(5vw, 56px)', background: '#f8fafc', color: '#1e293b' }}>
            <div style={{ maxWidth: '1050px', margin: '0 auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap', marginBottom: '20px' }}>
                    <div>
                        <h1 style={{ margin: 0, fontSize: '26px', color: '#0f172a' }}>❔ HYS Kullanım Kılavuzu</h1>
                        <p style={{ margin: '8px 0 0', color: '#64748b', lineHeight: 1.6 }}>
                            Menüleri ve tablo araçlarını arayın. Bir başlığa tıklayarak açıklamasını ve kullanım adımlarını açın.
                        </p>
                    </div>
                    <button type="button" onClick={downloadAiSource} style={buttonStyle} title="Yapay zekâ bilgi kaynağı olarak kullanılabilecek JSON dosyasını indir">
                        JSON kılavuz kaynağını indir
                    </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 1fr) minmax(180px, 260px)', gap: '10px', marginBottom: '10px' }}>
                    <input
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Örn. malzeme, kritik stok, Shift ile sıralama..."
                        aria-label="Kılavuz içinde ara"
                        style={{ width: '100%', boxSizing: 'border-box', padding: '11px 13px', border: '1px solid #cbd5e1', borderRadius: '7px', background: '#fff', color: '#1e293b', fontSize: '14px' }}
                    />
                    <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Kılavuz kategorisi" style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '7px', background: '#fff', color: '#1e293b' }}>
                        {categories.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                </div>
                <div style={{ marginBottom: '14px', color: '#64748b', fontSize: '12px' }}>{results.length} konu bulundu</div>

                {results.length === 0 ? (
                    <div style={{ padding: '28px', border: '1px dashed #cbd5e1', borderRadius: '8px', background: '#fff', color: '#64748b', textAlign: 'center' }}>
                        Bu aramayla eşleşen konu bulunamadı. Farklı bir kelime veya kategori deneyin.
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                        {results.map((entry) => {
                            const isOpen = openEntries.has(entry.id);
                            return (
                                <article key={entry.id} style={{ border: '1px solid #e2e8f0', borderRadius: '8px', background: '#fff', boxShadow: '0 1px 2px #0f172a0a', overflow: 'hidden' }}>
                                    <button type="button" onClick={() => toggleEntry(entry.id)} aria-expanded={isOpen} style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: '16px', padding: '14px 16px', border: 0, background: 'transparent', color: '#1e293b', cursor: 'pointer', textAlign: 'left' }}>
                                        <span>
                                            <span style={{ display: 'block', marginBottom: '4px', color: '#64748b', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{entry.category}{entry.phase ? ` · ${entry.phase}` : ''}</span>
                                            <strong style={{ fontSize: '15px' }}>{entry.title}</strong>
                                            <span style={{ display: 'block', marginTop: '4px', color: '#64748b', fontSize: '13px', lineHeight: 1.5 }}>{entry.summary}</span>
                                        </span>
                                        <span aria-hidden="true" style={{ color: '#64748b', fontSize: '16px' }}>{isOpen ? '−' : '+'}</span>
                                    </button>
                                    {isOpen && (
                                        <div style={{ padding: '0 16px 15px', borderTop: '1px solid #f1f5f9' }}>
                                            <ol style={{ paddingLeft: '21px', margin: '12px 0', color: '#334155', lineHeight: 1.7, fontSize: '13px' }}>
                                                {entry.steps.map((step, index) => <li key={`${entry.id}-${index}`} style={{ paddingLeft: '3px', marginBottom: '5px' }}>{step}</li>)}
                                            </ol>
                                            {entry.screenId && !entry.phase && (
                                                <button type="button" onClick={() => onNavigate(entry.screenId)} style={{ ...buttonStyle, borderColor: '#bfdbfe', background: '#eff6ff', color: '#1d4ed8' }}>
                                                    İlgili ekranı aç
                                                </button>
                                            )}
                                            {entry.keywords?.length > 0 && (
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '12px' }}>
                                                    {entry.keywords.map((keyword) => <span key={keyword} style={{ padding: '3px 7px', borderRadius: '999px', background: '#f1f5f9', color: '#64748b', fontSize: '11px' }}>{keyword}</span>)}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                )}

                <p style={{ marginTop: '20px', color: '#64748b', fontSize: '12px', lineHeight: 1.6 }}>
                    Kılavuz içeriği uygulamayla birlikte gelen yapılandırılmış JSON verisinden beslenir. Bu kaynak ileride HYS Yapay Zekâ Asistanı için bilgi tabanı olarak kullanılabilir.
                </p>
            </div>
        </div>
    );
}

export default UserGuidePage;
