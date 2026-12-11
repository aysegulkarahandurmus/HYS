export const toggleSort = (previous, key, addSecondary = false) => {
    const current = Array.isArray(previous)
        ? previous
        : previous?.key ? [previous] : [];

    if (!addSecondary) {
        const primary = current[0];
        if (primary?.key === key) {
            if (primary.direction === 'asc') return { key, direction: 'desc' };
            return { key: null, direction: 'asc' };
        }
        return { key, direction: 'asc' };
    }

    const index = current.findIndex((entry) => entry.key === key);
    if (index < 0) return [...current, { key, direction: 'asc' }];
    if (current[index].direction === 'asc') {
        return current.map((entry, entryIndex) => entryIndex === index ? { ...entry, direction: 'desc' } : entry);
    }
    return current.filter((entry) => entry.key !== key);
};

// Satırları seçili sütuna göre sırala (Sayı, Tarih, Boolean ve Türkçe metin uyumlu)
export const sortRows = (rows, sortConfig, valueGetter) => {
    const sortEntries = Array.isArray(sortConfig)
        ? sortConfig
        : sortConfig?.key ? [sortConfig] : [];
    if (sortEntries.length === 0) return rows;

    return [...rows].sort((a, b) => {
        for (const entry of sortEntries) {
            const dir = entry.direction === 'asc' ? 1 : -1;
            const aVal = valueGetter ? valueGetter(a, entry.key) : a[entry.key];
            const bVal = valueGetter ? valueGetter(b, entry.key) : b[entry.key];

            if (aVal == null && bVal == null) continue;
            if (aVal == null) return 1;
            if (bVal == null) return -1;

            let comparison = 0;
            if (typeof aVal === 'number' && typeof bVal === 'number') {
                comparison = aVal - bVal;
            } else if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
                comparison = aVal === bVal ? 0 : aVal ? -1 : 1;
            } else {
                comparison = String(aVal).localeCompare(String(bVal), 'tr-TR', { numeric: true, sensitivity: 'base' });
            }

            if (comparison !== 0) return comparison * dir;
        }
        return 0;
    });
};

// Sayfalama hesapla (Varsayılan: 10, Maksimum: 100)
export const paginateRows = (rows, page, pageSize) => {
    const safeSize = Math.min(100, Math.max(1, Number(pageSize) || 10));
    const totalCount = rows.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / safeSize));
    const safePage = Math.min(totalPages, Math.max(1, Number(page) || 1));
    const startIndex = (safePage - 1) * safeSize;
    const pagedRows = rows.slice(startIndex, startIndex + safeSize);

    return { pagedRows, safePage, totalPages, totalCount, safeSize };
};
