async function run() {
  try {
    const res = await fetch('https://www.paisabazaar.com/fixed-deposit/');
    const html = await res.text();
    
    // Regex to match bank name and interest rate (column-2)
    const rx = /href="https:\/\/www\.paisabazaar\.com\/[a-z0-9-]+\/fixed-deposits\/[^>]*>([^<]+)<\/a><\/td><td class="column-2">([0-9.]+)/g;
    let match;
    const rates = {};
    while ((match = rx.exec(html)) !== null) {
      const bank = match[1].trim();
      const rate = parseFloat(match[2]);
      rates[bank] = rate;
    }
    console.log("Parsed Rates:", rates);
  } catch (e) {
    console.error(e);
  }
}
run();
