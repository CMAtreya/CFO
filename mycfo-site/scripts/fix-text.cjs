const fs = require('fs');

// 1. ActuarialScene.tsx
let act = fs.readFileSync('src/scenes/ActuarialScene.tsx', 'utf8');
act = act.replace(/<Text\s+position=\{\[0, -1\.5, 0\]\}[\s\S]*?<\/Text>/,
  `<group position={[0, -1.5, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(8px)', padding: '4px 10px', borderRadius: '20px', border: '1px solid rgba(16, 185, 129, 0.4)', color: '#004532', fontSize: '9px', fontWeight: 700, fontFamily: 'var(--font-family-mono)', letterSpacing: '0.08em' }}>
            MONTE CARLO ACTUARIAL DENSITY • 1,000 RUN SIMULATION (ILLUSTRATIVE)
          </div>
        </Html>
      </group>`);
fs.writeFileSync('src/scenes/ActuarialScene.tsx', act);

// 2. AirGapScene.tsx
let air = fs.readFileSync('src/scenes/AirGapScene.tsx', 'utf8');
air = air.replace(/import\s*\{\s*Text\s*\}\s*from\s*'@react-three\/drei';/, "import { Html } from '@react-three/drei';");
air = air.replace(/<Text\s+position=\{\[0, -1\.8, 0\]\}[\s\S]*?<\/Text>/,
  `<group position={[0, -1.8, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(8px)', padding: '4px 10px', borderRadius: '20px', border: '1px solid rgba(16, 185, 129, 0.4)', color: '#004532', fontSize: '9px', fontWeight: 700, fontFamily: 'var(--font-family-mono)', letterSpacing: '0.08em' }}>
            TELEMETRY SEVERED • ZERO INGRESS / ZERO EGRESS
          </div>
        </Html>
      </group>`);
fs.writeFileSync('src/scenes/AirGapScene.tsx', air);

// 3. VaultsScene.tsx
let vlt = fs.readFileSync('src/scenes/VaultsScene.tsx', 'utf8');
vlt = vlt.replace(/import\s*\{\s*Text\s*\}\s*from\s*'@react-three\/drei';/, "import { Html } from '@react-three/drei';");
vlt = vlt.replace(/<group position=\{\[0, -0\.36, 0\]\}>[\s\S]*?<\/group>/,
  `<group position={[0, -0.36, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(8px)', padding: '3px 8px', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.3)', textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '9px', fontWeight: 700, color: '#0B1F1A' }}>{label}</div>
            <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '8px', color: '#10B981' }}>{sublabel}</div>
          </div>
        </Html>
      </group>`);
vlt = vlt.replace(/<Text\s+position=\{\[0, -2\.2, 0\]\}[\s\S]*?<\/Text>/,
  `<group position={[0, -2.2, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(8px)', padding: '4px 10px', borderRadius: '20px', border: '1px solid rgba(16, 185, 129, 0.4)', color: '#004532', fontSize: '9px', fontWeight: 700, fontFamily: 'var(--font-family-mono)', letterSpacing: '0.08em' }}>
            PHYSICAL PER-USER SQLITE ISOLATION • CONSOLIDATED HOUSEHOLD SOVEREIGNTY
          </div>
        </Html>
      </group>`);
fs.writeFileSync('src/scenes/VaultsScene.tsx', vlt);

console.log('ALL THREE SCENES SUCCESSFULLY UPDATED!');
