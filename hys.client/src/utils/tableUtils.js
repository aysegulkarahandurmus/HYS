export const toggleSort = (prev, key) => {
    if (prev.key !== key) return { key, direction: 'asc' };
    if (prev.direction === 'asc') return { key, direction: 'desc' };
    return { key: null, direction: 'asc' };
};

// Satırları seçili sütuna göre sırala (Sayı, Tarih, Boolean ve Türkçe metin uyumlu)
export const sortRows = (rows, sortConfig, valueGetter) => {
    if (!sortConfig?.key) return rows;

    const dir = sortConfig.direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
        const aVal = valueGetter ? valueGetter(a, sortConfig.key) : a[sortConfig.key];
        const bVal = valueGetter ? valueGetter(b, sortConfig.key) : b[sortConfig.key];

        if (aVal == null && bVal == null) return 0;
        if (aVal == null) return 1;
        if (bVal == null) return -1;

        if (typeof aVal === 'number' && typeof bVal === 'number') {
            return (aVal - bVal) * dir;
        }

        if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
            return (aVal === bVal ? 0 : aVal ? -1 : 1) * dir;
        }

        return String(aVal).localeCompare(String(bVal), 'tr-TR', { numeric: true, sensitivity: 'base' }) * dir;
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