import { useEffect, useState } from 'react';

export default function useTablePreferences(tableKey, defaultWidths) {
    const [widths, setWidths] = useState(() => {
        try {
            const saved = localStorage.getItem(`hys-table-widths-${tableKey}`);
            return saved ? { ...defaultWidths, ...JSON.parse(saved) } : defaultWidths;
        } catch {
            return defaultWidths;
        }
    });

    useEffect(() => {
        localStorage.setItem(
            `hys-table-widths-${tableKey}`,
            JSON.stringify(widths)
        );
    }, [tableKey, widths]);

    return [widths, setWidths];
}