

// Sıralama yönünü değiştir: yok -> artan (asc) -> azalan (desc) -> yok


// Tıklanabilir Sıralanabilir Sütun Başlığı
export function SortableTh({ label, sortKey, sortConfig, onSort, onResizeStart, onColumnDragStart, onColumnDrop, style = {} }) {
    const sortEntries = Array.isArray(sortConfig)
        ? sortConfig
        : sortConfig?.key ? [sortConfig] : [];
    const sortIndex = sortEntries.findIndex((entry) => entry.key === sortKey);
    const isActive = sortIndex >= 0;
    const arrow = !isActive ? '⇅' : sortEntries[sortIndex].direction === 'asc' ? '▲' : '▼';

    return (
        <th
            data-column-header="true"
            onClick={(event) => onSort(sortKey, event)}
            onDragOver={(event) => {
                if (onColumnDrop) event.preventDefault();
            }}
            onDrop={(event) => {
                if (!onColumnDrop) return;
                event.preventDefault();
                event.stopPropagation();
                const sourceKey = event.dataTransfer.getData('text/plain');
                const bounds = event.currentTarget.getBoundingClientRect();
                const insertBefore = event.clientX < bounds.left + bounds.width / 2;
                onColumnDrop(sortKey, sourceKey || undefined, insertBefore);
            }}
            title="Sıralamak için tıkla; ikinci ölçüt eklemek için Shift+tıkla; genişliği değiştirmek için sağ kenarı sürükle"
            style={{
                padding: '10px',
                cursor: 'pointer',
                userSelect: 'none',
                whiteSpace: 'nowrap',
                position: 'relative',
                ...style,
            }}
        >
            <span
                draggable={Boolean(onColumnDragStart)}
                onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', sortKey);
                    onColumnDragStart?.(sortKey);
                }}
                style={{ cursor: onColumnDragStart ? 'grab' : 'pointer' }}
            >
                {label}</span>
            <span style={{ marginLeft: '5px', fontSize: '11px', color: isActive ? '#2563eb' : '#94a3b8' }}>
                {isActive && sortEntries.length > 1 ? `${sortIndex + 1}` : ''}
                {arrow}
            </span>
            {onResizeStart && (
                <span
                    onMouseDown={(event) => onResizeStart(event)}
                    onClick={(event) => event.stopPropagation()}
                    title="Sütun genişliğini değiştirmek için sürükle"
                    style={{
                        position: 'absolute',
                        top: 0,
                        right: 0,
                        width: '7px',
                        height: '100%',
                        cursor: 'col-resize',
                        userSelect: 'none',
                    }}
                />
            )}
        </th>
    );
}

// Ortak Sayfalama ve Sayfa Atlama Çubuğu
function PaginationBar({ page, totalPages, totalCount, pageSize, onPageChange, onPageSizeChange }) {
    

    const safeTotalPages = Math.max(1, totalPages || 1);
    const startRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
    const endRow = Math.min(totalCount, page * pageSize);

    const applyPageJump = (value) => {
        const parsed = parseInt(value, 10);
        if (isNaN(parsed)) return;

        const target = Math.min(safeTotalPages, Math.max(1, parsed));
        if (target !== page) onPageChange(target);
    };

    const applyPageSize = (value) => {
        const parsed = parseInt(value, 10);
        const target = isNaN(parsed) ? 10 : Math.min(100, Math.max(1, parsed));

        if (target !== pageSize) {
            onPageSizeChange(target);
            onPageChange(1);
        }
    };

    const smallInputStyle = {
        width: '56px',
        padding: '4px 6px',
        textAlign: 'center',
        borderRadius: '4px',
        border: '1px solid #cbd5e1',
        backgroundColor: '#ffffff',
        color: '#1e293b',
        fontSize: '13px',
    };

    const btnStyle = (disabled) => ({
        padding: '5px 10px',
        borderRadius: '4px',
        border: '1px solid #cbd5e1',
        backgroundColor: disabled ? '#f1f5f9' : '#ffffff',
        color: disabled ? '#94a3b8' : '#1e293b',
        fontSize: '12px',
        fontWeight: '600',
        cursor: disabled ? 'not-allowed' : 'pointer',
    });

    return (
        <div
            style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                padding: '10px 14px',
                marginTop: '10px',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '13px',
                color: '#475569',
            }}
        >
            {/* Sol: Kayıt aralığı */}
            <div>
                Toplam <strong>{totalCount}</strong> kayıt
                {totalCount > 0 && (
                    <span> ({startRow} - {endRow} arası gösteriliyor)</span>
                )}
            </div>

            {/* Orta: Önceki / Sayfaya Atla / Sonraki */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)} style={btnStyle(page <= 1)}>
                    ◀ Önceki
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span>Sayfa</span>
                    <input
                        type="number"
                        min="1"
                        max={safeTotalPages}                        
                        key={page}
                        defaultValue={page}
                        onKeyDown={(e) => e.key === 'Enter' && applyPageJump(e.currentTarget.value)}
                        onBlur={(e) => applyPageJump(e.currentTarget.value)}
                        style={smallInputStyle}
                    />
                    <span>/ <strong>{safeTotalPages}</strong></span>
                    <button type="button" onClick={applyPageJump} style={btnStyle(false)}>
                        Git
                    </button>
                </div>

                <button type="button" disabled={page >= safeTotalPages} onClick={() => onPageChange(page + 1)} style={btnStyle(page >= safeTotalPages)}>
                    Sonraki ▶
                </button>
            </div>

            {/* Sağ: Sayfa başı kayıt adedi (Default: 10, Max: 100) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>Sayfa Başına (Max 100):</span>
                <input
                    type="number"
                    min="1"
                    max="100"
                    key={pageSize}
                    defaultValue={pageSize}
                    onKeyDown={(e) => e.key === 'Enter' && applyPageSize(e.currentTarget.value)}
                    onBlur={(e) => applyPageSize(e.currentTarget.value)}
                    style={smallInputStyle}
                />
                <button type="button" onClick={applyPageSize} style={btnStyle(false)}>
                    Uygula
                </button>
            </div>
        </div>
    );
}

export default PaginationBar;
