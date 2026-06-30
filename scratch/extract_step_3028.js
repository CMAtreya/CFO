const fs = require('fs');
const readline = require('readline');

const logPath = 'C:\\Users\\CHINMAYA M\\.gemini\\antigravity-ide\\brain\\b3af3933-2b2b-4fd1-93a4-8d7d87de3ee6\\.system_generated\\logs\\transcript_full.jsonl';
console.log('Reading full log:', logPath);

const rl = readline.createInterface({
  input: fs.createReadStream(logPath),
  crlfDelay: Infinity
});

rl.on('line', (line) => {
  if (line.includes('"step_index":3028') && line.includes('replace_file_content')) {
    try {
      const obj = JSON.parse(line);
      const call = obj.tool_calls.find(c => c.name === 'replace_file_content');
      if (call) {
        console.log('SUCCESS!');
        console.log(call.args.ReplacementContent);
      }
    } catch (e) {
      console.error(e);
    }
  }
});
