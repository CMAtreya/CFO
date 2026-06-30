const fs = require('fs');

async function run() {
  try {
    const res = await fetch('https://www.paisabazaar.com/fixed-deposit/fd-interest-rates/');
    const html = await res.text();
    
    // Look for SBI or Suryoday
    const index = html.indexOf('Suryoday');
    if (index !== -1) {
      console.log("Found 'Suryoday' at index:", index);
      console.log("Surrounding HTML:");
      console.log(html.substring(index - 200, index + 800));
    } else {
      console.log("Suryoday not found, trying SBI");
      const sbiIdx = html.indexOf('State Bank of India');
      if (sbiIdx !== -1) {
        console.log("Found 'State Bank of India' at index:", sbiIdx);
        console.log(html.substring(sbiIdx - 200, sbiIdx + 800));
      } else {
        console.log("Neither found.");
      }
    }
  } catch (e) {
    console.error("Error:", e);
  }
}

run();
