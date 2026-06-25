const fs = require('fs');
const path = require('path');

const logPath = 'C:\\Users\\CHINMAYA M\\.gemini\\antigravity-ide\\brain\\0d5370c6-a2fb-42a7-a459-7603ca2232df\\.system_generated\\logs\\transcript_full.jsonl';
const outputPath = path.join(__dirname, 'retirement_mockup.html');

const fileStream = fs.createReadStream(logPath, { encoding: 'utf8' });
let remaining = '';

fileStream.on('data', (chunk) => {
    remaining += chunk;
    let index = remaining.indexOf('\n');
    while (index > -1) {
        const line = remaining.substring(0, index);
        remaining = remaining.substring(index + 1);
        if (line.trim()) {
            try {
                const step = JSON.parse(line);
                if (step.step_index === 536) {
                    // Found the step
                    const content = step.content;
                    // Extract the HTML code from content
                    const match = content.match(/<!DOCTYPE html>[\s\S]+/i);
                    if (match) {
                        fs.writeFileSync(outputPath, match[0]);
                        console.log('Successfully wrote HTML mockup to scratch/retirement_mockup.html');
                        process.exit(0);
                    } else {
                        console.log('HTML mockup not found in step content.');
                        process.exit(1);
                    }
                }
            } catch (err) {
                console.error('Error parsing line:', err);
            }
        }
        index = remaining.indexOf('\n');
    }
});

fileStream.on('end', () => {
    console.log('Reached end of file without finding step 536.');
});
