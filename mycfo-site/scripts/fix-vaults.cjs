const fs = require('fs');

let vlt = fs.readFileSync('src/scenes/VaultsScene.tsx', 'utf8');
vlt = vlt.replace(/<group position=\{\[0, -0\.32, 0\]\}>[\s\S]*?<\/group>/,
  `<group position={[0, -0.32, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.94)', backdropFilter: 'blur(8px)', padding: '2px 8px', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.3)', textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
            <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '9px', fontWeight: 700, color: '#0B1F1A' }}>{label}</div>
            <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '8px', color: '#10B981' }}>{sublabel}</div>
          </div>
        </Html>
      </group>`);
fs.writeFileSync('src/scenes/VaultsScene.tsx', vlt);
console.log('VaultsScene updated successfully!');
