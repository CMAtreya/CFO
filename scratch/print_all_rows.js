const XLSX = require('c:/Users/CHINMAYA M/Downloads/MyCFO/node_modules/xlsx');
try {
  const workbook = XLSX.readFile('c:/Users/CHINMAYA M/Downloads/MyCFO/sample FD data.xlsx');
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
  for (let i = 1; i < json.length; i++) {
    console.log(`Row ${i}:`, json[i]);
  }
} catch (e) {
  console.error(e);
}
