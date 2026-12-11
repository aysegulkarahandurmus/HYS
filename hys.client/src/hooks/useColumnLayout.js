import { useEffect, useState } from 'react';

function useColumnLayout(storageKey, columnKeys) {
    const [columnOrder, setColumnOrder] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem(`${storageKey}-order`));
            if (!Array.isArray(saved)) return columnKeys;
            return [
                ...saved.filter((key) => columnKeys.includes(key)),
                ...columnKeys.filter((key) => !saved.includes(key)),
            ];
        } catch {
            return columnKeys;
        }
    });
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem(`${storageKey}-hidden`));
            return Array.isArray(saved) ? saved.filter((key) => columnKeys.includes(key)) : [];
        } catch {
            return [];
        }
    });
    const [draggedColumn, setDraggedColumn] = useState(null);

    useEffect(() => {
        localStorage.setItem(`${storageKey}-order`, JSON.stringify(columnOrder));
    }, [storageKey, columnOrder]);

    useEffect(() => {
        localStorage.setItem(`${storageKey}-hidden`, JSON.stringify(hiddenColumns));
    }, [storageKey, hiddenColumns]);

    const moveColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey) return;
        if (sourceKey === targetKey) {
            setHiddenColumns((current) => current.filter((key) => key !== sourceKey));
            setDraggedColumn(null);
            return;
        }

        setColumnOrder((current) => {
            const next = current.filter((key) => key !== sourceKey);
            const targetIndex = next.indexOf(targetKey);
            if (targetIndex < 0) return current;
            next.splice(targetIndex + (insertBefore ? 0 : 1), 0, sourceKey);
            return next;
        });
        setHiddenColumns((current) => current.filter((key) => key !== sourceKey));
        setDraggedColumn(null);
    };

    const visibleColumns = columnOrder.filter((key) => !hiddenColumns.includes(key));
    return { columnOrder, hiddenColumns, setHiddenColumns, draggedColumn, setDraggedColumn, moveColumn, visibleColumns };
}

export default useColumnLayout;
