import * as XLSX from 'xlsx';

export default function ExcelExportButton({
    rows,
    columns,
    columnWidths,
    fileName,
    sheetName = 'Liste',
}) {
    const getData = () => [
        columns.map((column) => column.header),
        ...rows.map((row) =>
            columns.map((column) =>
                typeof column.value === 'function'
                    ? column.value(row)
                    : row[column.value]
            )
        ),
    ];
    const getColumnWidth = (column) => columnWidths?.[column.key] ?? 140;

    const totalWidth = columns.reduce(
        (total, column) => total + getColumnWidth(column),
        0
    );

    const colGroupHtml = `<colgroup>${columns
        .map((column) => `<col style="width:${getColumnWidth(column)}px">`)
        .join('')}</colgroup>`;

    const tableHtml = (tableRows) =>
        `<table style="table-layout:fixed;border-collapse:collapse;width:${totalWidth}px">
        ${colGroupHtml}
        ${tableRows}
    </table>`;
    const exportExcel = () => {
        const worksheet = XLSX.utils.aoa_to_sheet(getData());
        worksheet['!cols'] = columns.map((column) => ({
            wch: Math.max(8, Math.round(getColumnWidth(column) / 7)),
        }));
        const workbook = XLSX.utils.book_new();

        XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
        XLSX.writeFile(workbook, `${fileName}.xlsx`);
    };

    const exportWord = () => {
        const tableRows = getData()
            .map(
                (row) =>
                    `<tr>${row
                        .map((cell) => `<td>${String(cell ?? '')}</td>`)
                        .join('')}</tr>`
            )
            .join('');

        const html = `
            <html>
                <head><meta charset="utf-8"></head>
                <body>
                    <table border="1">${tableHtml(tableRows)}</table>
                </body>
            </html>
        `;

        const blob = new Blob(['\ufeff', html], {
            type: 'application/msword',
        });

        downloadFile(blob, `${fileName}.doc`);
    };

    const exportPdf = () => {
        const printWindow = window.open('', '_blank');

        if (!printWindow) {
            alert('PDF oluşturmak için açılır pencereye izin verin.');
            return;
        }

        const tableRows = getData()
            .map(
                (row) =>
                    `<tr>${row
                        .map((cell) => `<td>${escapeHtml(cell ?? '')}</td>`)
                        .join('')}</tr>`
            )
            .join('');

        printWindow.document.write(`
            <html>
                <head>
                    <meta charset="utf-8">
                    <title>${escapeHtml(fileName)}</title>
                    <style>
                        body { font-family: Arial, sans-serif; }
                        table { width: 100%; border-collapse: collapse; }
                        th, td { border: 1px solid #999; padding: 6px; text-align: left; }
                        th { background: #eee; }
                    </style>
                </head>
                <body>
                    <h2>${escapeHtml(sheetName)}</h2>
                    ${tableHtml(tableRows)}
                    <script>window.onload = () => window.print();</script>
                </body>
            </html>
        `);

        printWindow.document.close();
    };

    const downloadFile = (blob, name) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = url;
        link.download = name;
        link.click();

        URL.revokeObjectURL(url);
    };

    const escapeHtml = (value) =>
        String(value).replace(/[&<>"']/g, (character) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
        })[character]);

    const buttonStyle = {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '34px',
        height: '34px',
        padding: '4px',
        border: '1px solid #cbd5e1',
        borderRadius: '6px',
        backgroundColor: '#ffffff',
        cursor: 'pointer',
    };

    return (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <button type="button" onClick={exportExcel} title="Excel'e aktar" aria-label="Excel'e aktar" style={buttonStyle}>
                <span aria-hidden="true" style={{ color: '#217346', fontWeight: 700 }}>X</span>
            </button>

            <button type="button" onClick={exportWord} title="Word'e aktar" aria-label="Word'e aktar" style={buttonStyle}>
                <span aria-hidden="true" style={{ color: '#2b579a', fontWeight: 700 }}>W</span>
            </button>

            <button type="button" onClick={exportPdf} title="PDF olarak yazdır veya kaydet" aria-label="PDF olarak yazdır veya kaydet" style={buttonStyle}>
                <span aria-hidden="true" style={{ color: '#c00', fontWeight: 700 }}>P</span>
            </button>
        </div>
    );
}