import * as XLSX from 'xlsx';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from './ActionButton';

export default function ExcelExportButton({
    rows,
    columns,
    columnWidths,
    fileName,
    sheetName = 'Liste',
    permissionModule,
}) {
    const canExport = (format) => !permissionModule || hasPermission(`${permissionModule}.export-${format}`);
    const canPrint = !permissionModule || hasPermission(`${permissionModule}.print`);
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
            wpx: getColumnWidth(column),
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
                        .map((cell) => `<td>${escapeHtml(cell ?? '')}</td>`)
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

    const printTable = (title) => {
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
                    <title>${escapeHtml(title)}</title>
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

    const exportPdf = () => printTable(fileName);
    const print = () => printTable(`${fileName}_Yazdir`);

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

    const hasAnyAction = canExport('excel') || canExport('word') || canExport('pdf') || canPrint;
    if (!hasAnyAction) return null;

    return (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            {canExport('excel') && <ActionButton variant="secondary" onClick={exportExcel} title="Excel'e aktar">Excel'e aktar</ActionButton>}

            {canExport('word') && <ActionButton variant="secondary" onClick={exportWord} title="Word'e aktar">Word'e aktar</ActionButton>}

            {canExport('pdf') && <ActionButton variant="secondary" onClick={exportPdf} title="PDF olarak dışa aktar">PDF olarak dışa aktar</ActionButton>}
            {canPrint && <ActionButton variant="secondary" onClick={print} title="Yazdır">Yazdır</ActionButton>}
        </div>
    );
}
