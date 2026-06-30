async function run() {
  try {
    const res = await fetch('https://www.paisabazaar.com/fixed-deposit/fd-interest-rates/');
    const html = await res.text();
    console.log("First 1000 chars:", html.substring(0, 1000));
  } catch (e) {
    console.error(e);
  }
}
run();
