import { useEffect, useState } from 'react';

function useTableGrouping(storageKey, columnKeys) {
    const [groupKeys, setGroupKeys] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem(`${storageKey}-groups`));
            return Array.isArray(saved) ? saved.filter((key) => columnKeys.includes(key)) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        localStorage.setItem(`${storageKey}-groups`, JSON.stringify(groupKeys));
    }, [storageKey, groupKeys]);

    return { groupKeys, setGroupKeys };
}

export default useTableGrouping;
