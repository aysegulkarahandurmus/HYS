import { Fragment, useState } from 'react';

function GroupedTableRows({ rows, groupKeys, columns, getGroupValue, renderRow, colSpan }) {
    const [collapsed, setCollapsed] = useState(() => new Set());

    const buildEntries = (sourceRows, depth = 0, path = []) => {
        if (depth >= groupKeys.length) return sourceRows.map((row) => ({ type: 'row', row }));

        const key = groupKeys[depth];
        const buckets = new Map();
        sourceRows.forEach((row) => {
            const rawValue = getGroupValue(row, key);
            const value = rawValue === null || rawValue === undefined || rawValue === '' ? '(Boş)' : String(rawValue);
            if (!buckets.has(value)) buckets.set(value, []);
            buckets.get(value).push(row);
        });

        return [...buckets.entries()]
            .sort(([left], [right]) => left.localeCompare(right, 'tr', { numeric: true, sensitivity: 'base' }))
            .flatMap(([value, bucketRows]) => {
                const id = JSON.stringify([...path, key, value]);
                const entry = { type: 'group', id, key, value, count: bucketRows.length, depth };
                return collapsed.has(id) ? [entry] : [entry, ...buildEntries(bucketRows, depth + 1, [...path, key, value])];
            });
    };

    const entries = groupKeys.length > 0 ? buildEntries(rows) : rows.map((row) => ({ type: 'row', row }));
    const columnLabels = new Map(columns.map((column) => [column.key, column.label]));

    return entries.map((entry, index) => {
        if (entry.type === 'row') {
            return <Fragment key={entry.row.id ?? entry.row.documentNo ?? index}>{renderRow(entry.row)}</Fragment>;
        }

        const isCollapsed = collapsed.has(entry.id);
        return (
            <tr key={entry.id} onClick={() => setCollapsed((current) => {
                const next = new Set(current);
                if (next.has(entry.id)) next.delete(entry.id);
                else next.add(entry.id);
                return next;
            })} style={{ background: '#e2e8f0', cursor: 'pointer', borderBottom: '1px solid #cbd5e1' }} title="Grubu açmak veya kapatmak için tıkla">
                <td colSpan={Math.max(1, colSpan)} style={{ padding: '8px 12px', fontWeight: 700, color: '#334155' }}>
                    <span style={{ display: 'inline-block', paddingLeft: `${entry.depth * 18}px` }}>
                        {isCollapsed ? '▸' : '▾'} {columnLabels.get(entry.key) || entry.key}: {entry.value} <span style={{ fontWeight: 400, color: '#64748b' }}>({entry.count})</span>
                    </span>
                </td>
            </tr>
        );
    });
}

export default GroupedTableRows;
