import { useEffect, useRef, useState } from 'react';

function ColumnVisibilityMenu({ columns, hiddenColumns, setHiddenColumns, draggedColumn, setDraggedColumn }) {
    const menuRef = useRef(null);
    const dragStart = useRef(null);
    const [offset, setOffset] = useState({ x: 0, y: 0 });

    useEffect(() => {
        const closeOnOutsideClick = (event) => {
            if (
                menuRef.current &&
                !menuRef.current.contains(event.target) &&
                !event.target.closest('[data-column-header="true"]')
            ) {
                menuRef.current.open = false;
            }
        };

        document.addEventListener('mousedown', closeOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeOnOutsideClick);
    }, []);

    const visibleCount = columns.length - hiddenColumns.length;
    const hidden = columns
        .filter((column) => hiddenColumns.includes(column.key))
        .sort((a, b) => a.label.localeCompare(b.label, 'tr'));

    const hideDraggedColumn = (event) => {
        event.preventDefault();
        if (!draggedColumn || visibleCount <= 1) return;
        setHiddenColumns((current) => current.includes(draggedColumn) ? current : [...current, draggedColumn]);
        setDraggedColumn(null);
    };

    return (
        <details ref={menuRef} style={{ position: 'relative' }}>
            <summary title="Gizli sütunları yönet" style={{ cursor: 'pointer', listStyle: 'none' }}>☷</summary>
            <div
                onDragOver={(event) => event.preventDefault()}
                onDrop={hideDraggedColumn}
                style={{
                    position: 'absolute', top: '30px', left: 0, zIndex: 20,
                    display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '8px',
                    width: '210px', minHeight: hidden.length === 0 ? '110px' : undefined,
                    maxHeight: '260px', overflowY: 'auto', padding: '0 10px 10px',
                    background: '#fff', border: '1px dashed #cbd5e1', borderRadius: '6px',
                    boxShadow: '0 4px 12px #0002', transform: `translate(${offset.x}px, ${offset.y}px)`,
                }}
            >
                <div
                    onPointerDown={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        dragStart.current = {
                            id: event.pointerId,
                            pointerX: event.clientX,
                            pointerY: event.clientY,
                            offsetX: offset.x,
                            offsetY: offset.y,
                        };
                        event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerMove={(event) => {
                        const start = dragStart.current;
                        if (!start || start.id !== event.pointerId) return;
                        setOffset({
                            x: start.offsetX + event.clientX - start.pointerX,
                            y: start.offsetY + event.clientY - start.pointerY,
                        });
                    }}
                    onPointerUp={(event) => {
                        if (dragStart.current?.id === event.pointerId) {
                            dragStart.current = null;
                            event.currentTarget.releasePointerCapture(event.pointerId);
                        }
                    }}
                    style={{ margin: '0 -10px 2px', padding: '8px 10px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', cursor: 'move', touchAction: 'none', fontSize: '12px', fontWeight: 600, color: '#475569' }}
                    title="Popup'ı taşımak için sürükle"
                >
                    Gizli sütunlar · taşımak için sürükle
                </div>
                {hidden.length === 0 ? (
                    <div style={{ display: 'grid', placeItems: 'center', flex: 1, minHeight: '64px', padding: '8px', color: '#64748b', fontSize: '12px', textAlign: 'center' }}>
                        Gizli sütun yok. Bir sütunu buraya sürükleyerek gizleyebilirsin.
                    </div>
                ) : hidden.map((column) => (
                    <button
                        key={column.key}
                        type="button"
                        draggable
                        onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = 'move';
                            event.dataTransfer.setData('text/plain', column.key);
                            setDraggedColumn(column.key);
                        }}
                        onClick={() => setHiddenColumns((current) => current.filter((key) => key !== column.key))}
                        title="Tabloya geri eklemek için başlığa sürükle veya tıkla"
                        style={{ padding: '6px 9px', border: '1px solid #cbd5e1', borderRadius: '5px', background: '#f1f5f9', cursor: 'grab', width: '100%', textAlign: 'left' }}
                    >
                        {column.label}
                    </button>
                ))}
            </div>
        </details>
    );
}

export default ColumnVisibilityMenu;
