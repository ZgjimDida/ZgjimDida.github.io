// Converts the malformed data.ts into a valid ES module: data.js
// Usage: node convert-data.js
const fs = require('fs');

const lines = fs.readFileSync('data.ts', 'utf8').split(/\r?\n/);
const rows = [];
const bad = [];

const num = (v) => (v === '' ? null : Number(v));

lines.forEach((raw, i) => {
  let line = raw.trim();
  if (!line || line === '[' || line === ']') return;
  line = line.replace(/^\[/, '').replace(/\]$/, '').replace(/,$/, '');

  const m = line.match(
    /^\{"month":([^,]*),"country":(.*),"hs2":([^,]*),"hs4":([^,]*),"hs6":([^,]*),"hs10":([^,]*),"units":([^,]*),"value":([^,]*),"weight":([^,]*),"dt":([^,]*),"at":([^,]*),"tvsh":?([^}]*)\}$/
  );
  if (!m) { bad.push(i + 1); return; }

  rows.push({
    month: num(m[1]),
    country: m[2].trim(),
    hs2: m[3], hs4: m[4], hs6: m[5], hs10: m[6], // kept as strings (leading zeros)
    units: num(m[7]),
    value: num(m[8]),
    weight: num(m[9]),
    dt: num(m[10]),
    at: num(m[11]),
    tvsh: num(m[12]),
  });
});

// JSON.parse of a string literal is parsed much faster by browsers than a huge object literal
fs.writeFileSync('data.js', 'var data = JSON.parse(' + JSON.stringify(JSON.stringify(rows)) + ');\n');
console.log(`Converted ${rows.length} rows -> data.js`);
if (bad.length) console.log(`Skipped ${bad.length} unparseable lines, e.g. line(s): ${bad.slice(0, 10).join(', ')}`);
