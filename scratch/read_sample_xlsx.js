const XLSX = require('c:/Users/CHINMAYA M/Downloads/MyCFO/node_modules/xlsx');
const fs = require('fs');

try {
  const workbook = XLSX.readFile('c:/Users/CHINMAYA M/Downloads/MyCFO/sample FD data.xlsx');
  const sheetName = workbook.SheetNames[0];
  console.log("Sheet Name:", sheetName);
  const worksheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
  console.log("Number of rows:", json.length);
  console.log("Headers:", json[0]);
  console.log("Sample Row 1:", json[1]);
  console.log("Sample Row 2:", json[2]);
  console.log("Sample Row 3:", json[3]);
  console.log("Sample Row 4:", json[4]);
} catch (e) {
  console.error("Error reading file:", e);
}
