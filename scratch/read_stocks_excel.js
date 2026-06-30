const XLSX = require('xlsx');
const path = require('path');

const filePath = 'c:/Users/CHINMAYA M/Downloads/MyCFO/Sample stocks page.xlsx';
const workbook = XLSX.readFile(filePath);
const sheetName = workbook.SheetNames[0];
const worksheet = workbook.Sheets[sheetName];
const data = XLSX.utils.sheet_to_json(worksheet);

console.log('Excel contents:');
data.forEach((row, i) => {
  console.log(`Row ${i + 1}:`, row);
});
