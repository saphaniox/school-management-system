import { strToU8, zip } from 'fflate';

interface SchoolDataExport {
  exported_at: string;
  school_id: string;
  data: Record<string, unknown>;
}

function readableHeader(value: string) {
  return value.split('_').map((part) => part.toLowerCase() === 'id'
    ? 'ID'
    : part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function csvCell(value: unknown) {
  let text: string;
  if (value === null || value === undefined) text = '';
  else if (typeof value === 'string') {
    text = /^[\t\r ]*[=+\-@]/.test(value) ? `'${value}` : value;
  } else if (typeof value === 'number' || typeof value === 'boolean') text = String(value);
  else text = JSON.stringify(value) ?? '';
  return `"${text.replace(/"/g, '""')}"`;
}

function csvTable(headers: string[], rows: unknown[][]) {
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export async function createSchoolDataCsvBundle(exportData: SchoolDataExport) {
  const files: Record<string, Uint8Array> = {};
  const entries = Object.entries(exportData.data);
  files['export-info.csv'] = strToU8(csvTable(
    ['Field', 'Value'],
    [
      ['Exported at', exportData.exported_at],
      ['School ID', exportData.school_id],
      ...entries.map(([tableName]) => ['Data table', `${tableName}.csv`]),
    ]
  ));
  for (const [tableName, rawRows] of Object.entries(exportData.data)) {
    if (!Array.isArray(rawRows)) {
      throw new Error(`The school export contains invalid rows for "${tableName}".`);
    }
    const rows = rawRows.map((row) => {
      if (typeof row !== 'object' || row === null || Array.isArray(row)) {
        throw new Error(`The school export contains an invalid record in "${tableName}".`);
      }
      return row as Record<string, unknown>;
    });
    if (!rows.length) {
      files[`${tableName}.csv`] = strToU8(csvTable(['Information'], [['No records in this table.']]));
      continue;
    }

    const fields = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    if (!fields.length) {
      files[`${tableName}.csv`] = strToU8(csvTable(['Information'], [['No fields in these records.']]));
      continue;
    }
    const formattedHeaders = fields.map(readableHeader);
    const headers = formattedHeaders.map((header, index) => (
      formattedHeaders.indexOf(header) === index ? header : `${header} (${index + 1})`
    ));
    files[`${tableName}.csv`] = strToU8(csvTable(
      headers,
      rows.map((row) => fields.map((field) => row[field]))
    ));
  }

  return new Promise<Buffer>((resolve, reject) => {
    zip(files, { level: 6 }, (error, zipped) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(Buffer.from(zipped));
    });
  });
}
