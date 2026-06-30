const excelQtys = [50, 100, 75, 30, 200, 40, 20, 500];

// Equation to solve:
// 155 * x0 + 108 * x1 + 81 * x2 + 215 * x3 + 30 * x4 + 265 * x5 + 380 * x6 = 45175
// and then check if x7 = (23500 - (65*x0 + 32*x1 + 54*x2 + 95*x3 + 12*x4 + 15*x5 + 170*x6)) / 22 is a non-negative integer.

console.log("Searching for solutions...");

let solutions = [];
// Let's iterate over variables from x6 down to x0 to prune quickly
for (let x6 = Math.floor(45175 / 380); x6 >= 0; x6--) {
  let rem6 = 45175 - 380 * x6;
  for (let x5 = Math.floor(rem6 / 265); x5 >= 0; x5--) {
    let rem5 = rem6 - 265 * x5;
    for (let x3 = Math.floor(rem5 / 215); x3 >= 0; x3--) {
      let rem3 = rem5 - 215 * x3;
      for (let x0 = Math.floor(rem3 / 155); x0 >= 0; x0--) {
        let rem0 = rem3 - 155 * x0;
        for (let x1 = Math.floor(rem0 / 108); x1 >= 0; x1--) {
          let rem1 = rem0 - 108 * x1;
          for (let x2 = Math.floor(rem1 / 81); x2 >= 0; x2--) {
            let rem2 = rem1 - 81 * x2;
            if (rem2 % 30 === 0) {
              let x4 = rem2 / 30;
              let x7_num = 23500 - (65*x0 + 32*x1 + 54*x2 + 95*x3 + 12*x4 + 15*x5 + 170*x6);
              if (x7_num >= 0 && x7_num % 22 === 0) {
                let x7 = x7_num / 22;
                let sol = [x0, x1, x2, x3, x4, x5, x6, x7];
                solutions.push(sol);
              }
            }
          }
        }
      }
    }
  }
}

// Sort solutions by number of non-zero elements
solutions.sort((a, b) => {
  const nonZerosA = a.filter(x => x > 0).length;
  const nonZerosB = b.filter(x => x > 0).length;
  return nonZerosA - nonZerosB;
});

console.log(`Total solutions found: ${solutions.length}`);
console.log("Top 10 sparsest solutions:");
solutions.slice(0, 10).forEach((sol, index) => {
  const nonZeros = sol.filter(x => x > 0).length;
  console.log(`\nSolution #${index + 1} (Non-zero elements: ${nonZeros}):`);
  console.log("  Extra Qtys:", sol);
  console.log("  Total Qtys:", excelQtys.map((eq, i) => eq + sol[i]));
});


console.log(`Finished search. Found ${solutions.length} solutions.`);
