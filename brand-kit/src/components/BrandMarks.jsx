import { motion } from 'motion/react';
import { SPRINGS } from '../tokens';

/**
 * Option 03 (Slanted Monolith Badge) built with SEPARABLE animated layers so the
 * Canopy rear plane ("من لاريير") and Growth Lime leading bar animate independently.
 */
export function AnimatedErpOttsLogo({ className = 'w-56 h-56', playKey = 0 }) {
  return (
    <motion.svg
      key={playKey}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      className={className}
      role="img"
      aria-label="ERP-OTTS Option 03 Logo"
      style={{ direction: 'ltr', overflow: 'visible' }}
      initial="hidden"
      animate="visible"
    >
      <defs>
        <clipPath id="bk-front-clip">
          <path d="M 85.16,26.00 L 210.00,26.00 Q 238.00,26.00 231.21,53.16 L 198.79,182.84 Q 192.00,210.00 164.00,210.00 L 40.00,210.00 Q 12.00,210.00 18.79,182.84 L 51.21,53.16 Q 58.00,26.00 85.16,26.00 Z" />
        </clipPath>
      </defs>

      {/* Layer 1 (Rear / "من لاريير"): Canopy offset backing plane slides diagonally into lock */}
      <motion.path
        d="M 93.16,40.00 L 218.00,40.00 Q 246.00,40.00 239.21,67.16 L 206.79,196.84 Q 200.00,224.00 172.00,224.00 L 48.00,224.00 Q 20.00,224.00 26.79,196.84 L 59.21,67.16 Q 66.00,40.00 93.16,40.00 Z"
        fill="#1F5A3A"
        variants={{
          hidden: { x: -20, y: -22, opacity: 0 },
          visible: { x: 0, y: 0, opacity: 1, transition: { ...SPRINGS.hero, delay: 0.18 } },
        }}
      />

      {/* Layer 2 (Hero Slab): Forest Deep monolith */}
      <motion.path
        d="M 85.16,26.00 L 210.00,26.00 Q 238.00,26.00 231.21,53.16 L 198.79,182.84 Q 192.00,210.00 164.00,210.00 L 40.00,210.00 Q 12.00,210.00 18.79,182.84 L 51.21,53.16 Q 58.00,26.00 85.16,26.00 Z"
        fill="#0F2A1D"
        variants={{
          hidden: { scale: 0.88, opacity: 0 },
          visible: { scale: 1, opacity: 1, transition: { ...SPRINGS.hero, delay: 0.05 } },
        }}
      />

      {/* Layer 3: Subtle interior tonal facet */}
      <g clipPath="url(#bk-front-clip)">
        <motion.polygon
          points="0,0 104,0 32,122 0,122"
          fill="#143A26"
          variants={{
            hidden: { x: -40, opacity: 0 },
            visible: { x: 0, opacity: 1, transition: { ...SPRINGS.crisp, delay: 0.25 } },
          }}
        />
      </g>

      {/* Layer 4: Growth Lime leading-edge slash */}
      <motion.polygon
        points="56,220 144,220 149,212 61,212"
        fill="#B6E04A"
        variants={{
          hidden: { scaleX: 0, opacity: 0 },
          visible: { scaleX: 1, opacity: 1, transition: { ...SPRINGS.crisp, delay: 0.42 } },
        }}
        style={{ transformOrigin: '60px 216px' }}
      />

      {/* Layer 5: Official OTTS twin-ribbon mark (never mirrored or stretched) */}
      <motion.g
        transform="translate(50.00, 80.92) scale(0.54170)"
        fill="#F7F5EF"
        variants={{
          hidden: { y: 12, opacity: 0 },
          visible: { y: 0, opacity: 1, transition: { ...SPRINGS.crisp, delay: 0.3 } },
        }}
      >
        <path d="M 59.21,0.00 H 259.55 A 21.05,21.05 0 0 1 277.47,32.10 H 84.22 L 65.65,63.63 H 20.93 L 39.50,32.10 H 24.91 L 36.00,13.27 A 26.94,26.94 0 0 1 59.21,0.00 Z" />
        <path d="M 18.91,67.90 H 212.16 L 230.74,36.37 H 275.45 L 256.88,67.90 H 271.48 L 260.39,86.73 A 26.94,26.94 0 0 1 237.17,100.00 H 0.00 Z" />
      </motion.g>

      {/* Layer 6: Geometric ERP wordmark */}
      <motion.g
        transform="translate(79.18, 152.00) scale(0.880)"
        fill="#EFE8DA"
        variants={{
          hidden: { y: 10, opacity: 0 },
          visible: { y: 0, opacity: 1, transition: { ...SPRINGS.crisp, delay: 0.48 } },
        }}
      >
        <path d="M0,0 H21 V4.8 H5.6 V10.5 H18.5 V15.3 H5.6 V21.2 H21 V26 H0 Z" />
        <path d="M29,0 H45 C51.5,0 55.5,3.6 55.5,9 C55.5,13 53,16 49,17 L56,26 H49.5 L43,17.5 H34.6 V26 H29 Z M34.6,4.8 V13 H44 C47.5,13 49.5,11.5 49.5,8.9 C49.5,6.3 47.5,4.8 44,4.8 Z" />
        <path d="M64,0 H80 C86.5,0 90.5,3.6 90.5,9 C90.5,14.4 86.5,18 80,18 H69.6 V26 H64 Z M69.6,4.8 V13.2 H79.5 C83,13.2 85,11.5 85,9 C85,6.5 83,4.8 79.5,4.8 Z" />
      </motion.g>
    </motion.svg>
  );
}

export function OttsOfficialMark({ className = 'w-20 h-auto' }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280.60 100.00" className={className} style={{ direction: 'ltr' }}>
      <g fill="currentColor">
        <path d="M 59.21,0.00 H 259.55 A 21.05,21.05 0 0 1 277.47,32.10 H 84.22 L 65.65,63.63 H 20.93 L 39.50,32.10 H 24.91 L 36.00,13.27 A 26.94,26.94 0 0 1 59.21,0.00 Z" />
        <path d="M 18.91,67.90 H 212.16 L 230.74,36.37 H 275.45 L 256.88,67.90 H 271.48 L 260.39,86.73 A 26.94,26.94 0 0 1 237.17,100.00 H 0.00 Z" />
      </g>
    </svg>
  );
}

export const SOLID_ICONS = [
  { id: 'dashboard', label: 'لوحة التحكم', d: 'M3 3h8v10H3zM13 3h8v6h-8zM13 11h8v10h-8zM3 15h8v6H3z' },
  { id: 'pos', label: 'نقطة البيع', d: 'M2.25 3.5a1 1 0 0 1 1-1h1.63a1.75 1.75 0 0 1 1.71 1.38L7.1 6h12.64a1.75 1.75 0 0 1 1.69 2.2l-1.56 5.83A2.75 2.75 0 0 1 17.22 16H9.07a2.75 2.75 0 0 1-2.68-2.14L4.7 4.75H3.25a1 1 0 0 1-1-1.25ZM9.25 17.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm8 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z' },
  { id: 'package', label: 'المخزون', d: 'M12.92 2.27a2 2 0 0 0-1.84 0L3.9 5.95l8.1 4.1 8.1-4.1-7.18-3.68ZM2.75 7.42v8.28a2 2 0 0 0 1.09 1.78l7.28 3.74v-9.65L2.75 7.42ZM21.25 7.42l-8.37 4.15v9.65l7.28-3.74a2 2 0 0 0 1.09-1.78V7.42Z' },
  { id: 'users', label: 'الزبائن', d: 'M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-6.75 15.25c0-3.17 2.86-5.5 6.75-5.5s6.75 2.33 6.75 5.5v.5A1.25 1.25 0 0 1 14.5 21h-11a1.25 1.25 0 0 1-1.25-1.25v-.5Z' },
  { id: 'truck', label: 'الموردون', d: 'M2 6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10H2V6Zm14.5 2.5H19a2 2 0 0 1 1.6.8l1.6 2.13a2 2 0 0 1 .4 1.2V16h-6.1V8.5Z' },
  { id: 'invoice', label: 'الفواتير', d: 'M6 2.5A2.5 2.5 0 0 0 3.5 5v14A2.5 2.5 0 0 0 6 21.5h12a2.5 2.5 0 0 0 2.5-2.5V8.8a2 2 0 0 0-.59-1.41l-4.3-4.3A2 2 0 0 0 14.2 2.5H6Z' },
  { id: 'chart', label: 'التقارير', d: 'M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H5Zm2.5 10h2v5.5h-2V13Zm3.5-5.5h2V18.5h-2v-11Zm3.5 3h2v8h-2v-8Z' },
  { id: 'shield', label: 'الأمان', d: 'M12 2.2a1.5 1.5 0 0 0-.65.15L4.4 5.55A1.5 1.5 0 0 0 3.5 6.9v5.35c0 4.66 3.16 8.33 8.03 9.7a1.7 1.7 0 0 0 .94 0c4.87-1.37 8.03-5.04 8.03-9.7V6.9a1.5 1.5 0 0 0-.9-1.35l-6.95-3.2A1.5 1.5 0 0 0 12 2.2Z' },
];
