import { hasPermission } from '../auth/permissionAccess';
import ActionButton from './ActionButton';

function ColumnGroupingBar({ columns, groupKeys, setGroupKeys, permissionModule }) {
    if (permissionModule && !hasPermission(`${permissionModule}.report`)) return null;
    const handleDrop = (event, targetKey = null) => {
        event.preventDefault();
        event.stopPropagation();
        const draggedKey = event.dataTransfer.getData('text/plain');
        if (!columns.some((column) => column.key === draggedKey)) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const insertBefore = event.clientX < bounds.left + bounds.width / 2;

        setGroupKeys((current) => {
            const sourceIndex = current.indexOf(draggedKey);
            if (sourceIndex < 0) {
                if (current.includes(draggedKey)) return current;
                if (!targetKey) return [...current, draggedKey];
                const targetIndex = current.indexOf(targetKey);
                if (targetIndex < 0) return [...current, draggedKey];
                const next = [...current];
                next.splice(targetIndex + (insertBefore ? 0 : 1), 0, draggedKey);
                return next;
            }

            if (!targetKey || draggedKey === targetKey) return current;
            const next = current.filter((key) => key !== draggedKey);
            const targetIndex = next.indexOf(targetKey);
            if (targetIndex < 0) return current;
            next.splice(targetIndex + (insertBefore ? 0 : 1), 0, draggedKey);
            return next;
        });
    };

    const labels = new Map(columns.map((column) => [column.key, column.label]));

    return (
        <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => handleDrop(event)}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '38px', marginBottom: '8px', padding: '6px 10px', border: '1px dashed #94a3b8', borderRadius: '6px', background: groupKeys.length ? '#f8fafc' : '#ffffff' }}
            title="Gruplamak için sütun başlığını buraya sürükle"
        >
            <strong style={{ flexShrink: 0, color: '#475569', fontSize: '12px' }}>Gruplama:</strong>
            {groupKeys.length === 0 ? (
                <span style={{ color: '#64748b', fontSize: '12px' }}>Sütun başlığını buraya bırak</span>
            ) : groupKeys.map((key, index) => (
                <span
                    key={key}
                    draggable
                    onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', key);
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => handleDrop(event, key)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 7px', border: '1px solid #bfdbfe', borderRadius: '5px', background: '#eff6ff', color: '#1e40af', fontSize: '12px', cursor: 'grab' }}
                    title="Sürükleyerek grup sırasını değiştir"
                >
                    {index + 1}. {labels.get(key) || key}
                    <ActionButton action="cancel" variant="secondary" onClick={() => setGroupKeys((current) => current.filter((item) => item !== key))} aria-label={`${labels.get(key) || key} grubunu kaldır`} style={{ minHeight: 28, padding: '4px 7px' }}>Kaldır</ActionButton>
                </span>
            ))}
        </div>
    );
}

export default ColumnGroupingBar;
