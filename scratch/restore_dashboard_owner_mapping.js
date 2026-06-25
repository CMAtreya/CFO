const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'src', 'components', 'Dashboard.jsx');
let content = fs.readFileSync(filePath, 'utf8');

const target = `        sumByOwner(savings, (row) => row.balance, 'owner_id', 'savings');`;

const insertion = `
        sumByOwner(fds, (row) => row.principal, 'owner_id', 'fd');
        sumByOwner(stocks, (row) => Number(row.valueAtMarket || (Number(row.qty || 0) * Number(row.cmp || 0))), 'owner_id', 'stocks');
        sumByOwner(mfs, (row) => row.marketValue, 'owner_id', 'mf');
        sumByOwner(retirals, (row) => row.currentAmount, 'owner_id', 'retirals');
        sumByOwner(bonds, (row) => row.valueAtMarket, 'owner_id', 'bonds');
        sumByOwner(commodities, (row) => row.amount, 'owner_id', 'commodities');
        sumByOwner(pms, (row) => row.currentAmount, 'owner_id', 'pms');
        sumByOwner(property, (row) => row.marketValue, 'owner_id', 'property');
        sumByOwner(insurance, (row) => row.sumAssured, 'owner_id', 'insurance');
        sumByOwner(loans, (row) => row.outstanding, 'owner_id', 'loans');

        const byOwner = [...allOwnerIds].map((ownerId) => {
          const bucket = ensureBucket(ownerId);
          const positiveTotal = bucket.savings + bucket.fd + bucket.stocks + bucket.mf + bucket.retirals + bucket.bonds + bucket.commodities + bucket.pms + bucket.property;
          const netWorthByOwner = positiveTotal - bucket.loans;
          return {
            id: bucket.id,
            name: bucket.name,
            savings: bucket.savings,
            fd: bucket.fd,
            stocks: bucket.stocks,
            mf: bucket.mf,
            retirals: bucket.retirals,
            bonds: bucket.bonds,
            commodities: bucket.commodities,
            pms: bucket.pms,
            property: bucket.property,
            insurance: bucket.insurance,
            loans: bucket.loans,
            totalAssets: positiveTotal,
            netWorth: netWorthByOwner,
          };
        }).filter((row) => row.totalAssets > 0 || row.loans > 0);

        setFamilyAssetRows(byOwner.length ? byOwner : [
          { id: 'unassigned', name: 'No linked assets yet', savings: 0, fd: 0, stocks: 0, mf: 0, retirals: 0, bonds: 0, commodities: 0, pms: 0, property: 0, insurance: 0, loans: 0, totalAssets: 0, netWorth: 0 },
        ]);`;

const index = content.indexOf(target);
if (index === -1) {
  console.error("Target sumByOwner(savings...) not found!");
  process.exit(1);
}

const result = content.substring(0, index + target.length) + insertion + content.substring(index + target.length);
fs.writeFileSync(filePath, result, 'utf8');
console.log("Restored owner asset mapping code in Dashboard.jsx successfully!");
