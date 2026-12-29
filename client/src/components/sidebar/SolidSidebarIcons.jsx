/**
 * Solid-filled (ZERO stroke) 24x24 geometric icons for the sidebar,
 * floating mini rail, branch flyout card, and mobile bottom dock.
 * Pure fill="currentColor" keeps the visual weight strong, crisp, and
 * completely free of external icon library bloat.
 */

function Icon({ children, className = 'size-5', ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {children}
    </svg>
  );
}

export function OttsLogoMark({ className = 'w-6 h-auto' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 280.60 100.00"
      className={className}
      role="img"
      aria-label="OTTS Groupe"
      style={{ direction: 'ltr' }}
    >
      <g fill="currentColor">
        <path d="M 59.21,0.00 H 259.55 A 21.05,21.05 0 0 1 277.47,32.10 H 84.22 L 65.65,63.63 H 20.93 L 39.50,32.10 H 24.91 L 36.00,13.27 A 26.94,26.94 0 0 1 59.21,0.00 Z" />
        <path d="M 18.91,67.90 H 212.16 L 230.74,36.37 H 275.45 L 256.88,67.90 H 271.48 L 260.39,86.73 A 26.94,26.94 0 0 1 237.17,100.00 H 0.00 Z" />
      </g>
    </svg>
  );
}

export function ErpOttsLogo({ className = 'size-9' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      className={className}
      role="img"
      aria-label="ERP-OTTS"
      style={{ direction: 'ltr' }}
    >
      <defs>
        <clipPath id="erp-otts-front-clip">
          <path d="M 85.16,26.00 L 210.00,26.00 Q 238.00,26.00 231.21,53.16 L 198.79,182.84 Q 192.00,210.00 164.00,210.00 L 40.00,210.00 Q 12.00,210.00 18.79,182.84 L 51.21,53.16 Q 58.00,26.00 85.16,26.00 Z" />
        </clipPath>
      </defs>
      <path
        d="M 93.16,40.00 L 218.00,40.00 Q 246.00,40.00 239.21,67.16 L 206.79,196.84 Q 200.00,224.00 172.00,224.00 L 48.00,224.00 Q 20.00,224.00 26.79,196.84 L 59.21,67.16 Q 66.00,40.00 93.16,40.00 Z"
        fill="#1F5A3A"
      />
      <path
        d="M 85.16,26.00 L 210.00,26.00 Q 238.00,26.00 231.21,53.16 L 198.79,182.84 Q 192.00,210.00 164.00,210.00 L 40.00,210.00 Q 12.00,210.00 18.79,182.84 L 51.21,53.16 Q 58.00,26.00 85.16,26.00 Z"
        fill="#0F2A1D"
      />
      <g clipPath="url(#erp-otts-front-clip)">
        <polygon points="0,0 104,0 32,122 0,122" fill="#143A26" />
      </g>
      <polygon points="56,220 144,220 149,212 61,212" fill="#B6E04A" />
      <g transform="translate(50.00, 80.92) scale(0.54170)" fill="#F7F5EF">
        <path d="M 59.21,0.00 H 259.55 A 21.05,21.05 0 0 1 277.47,32.10 H 84.22 L 65.65,63.63 H 20.93 L 39.50,32.10 H 24.91 L 36.00,13.27 A 26.94,26.94 0 0 1 59.21,0.00 Z" />
        <path d="M 18.91,67.90 H 212.16 L 230.74,36.37 H 275.45 L 256.88,67.90 H 271.48 L 260.39,86.73 A 26.94,26.94 0 0 1 237.17,100.00 H 0.00 Z" />
      </g>
      <g transform="translate(79.18, 152.00) scale(0.880)" fill="#EFE8DA">
        <path d="M0,0 H21 V4.8 H5.6 V10.5 H18.5 V15.3 H5.6 V21.2 H21 V26 H0 Z" />
        <path d="M29,0 H45 C51.5,0 55.5,3.6 55.5,9 C55.5,13 53,16 49,17 L56,26 H49.5 L43,17.5 H34.6 V26 H29 Z M34.6,4.8 V13 H44 C47.5,13 49.5,11.5 49.5,8.9 C49.5,6.3 47.5,4.8 44,4.8 Z" />
        <path d="M64,0 H80 C86.5,0 90.5,3.6 90.5,9 C90.5,14.4 86.5,18 80,18 H69.6 V26 H64 Z M69.6,4.8 V13.2 H79.5 C83,13.2 85,11.5 85,9 C85,6.5 83,4.8 79.5,4.8 Z" />
      </g>
    </svg>
  );
}

export function SolidStore({ className }) {
  return (
    <Icon className={className}>
      <path d="M4.2 3.5A1.5 1.5 0 0 1 5.6 2.5h12.8a1.5 1.5 0 0 1 1.4 1L21.5 8a3.25 3.25 0 0 1-3 4.5c-.66 0-1.28-.2-1.8-.55A3.2 3.2 0 0 1 14.5 12.5a3.2 3.2 0 0 1-2.5-1.2 3.2 3.2 0 0 1-2.5 1.2 3.2 3.2 0 0 1-2.2-.55c-.52.35-1.14.55-1.8.55a3.25 3.25 0 0 1-3-4.5l1.7-4.5Z" />
      <path d="M4 13.9c.48.07.99.1 1.5.1.8 0 1.55-.18 2.2-.5.65.32 1.4.5 2.15.5.8 0 1.52-.2 2.15-.55.63.35 1.35.55 2.15.55.75 0 1.5-.18 2.15-.5.65.32 1.4.5 2.2.5.51 0 1.02-.03 1.5-.1V20a2 2 0 0 1-2 2h-3.5v-5a1.5 1.5 0 0 0-1.5-1.5h-2A1.5 1.5 0 0 0 9.5 17v5H6a2 2 0 0 1-2-2v-6.1Z" />
    </Icon>
  );
}

export function SolidSearch({ className }) {
  return (
    <Icon className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10.5 2.75a7.75 7.75 0 1 0 4.86 13.79l3.92 3.92a1.25 1.25 0 0 0 1.77-1.77l-3.92-3.92A7.75 7.75 0 0 0 10.5 2.75Zm-5.25 7.75a5.25 5.25 0 1 1 10.5 0 5.25 5.25 0 0 1-10.5 0Z"
      />
    </Icon>
  );
}

export function SolidBarChart({ className }) {
  return (
    <Icon className={className}>
      <path d="M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H5Zm2.5 10a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v4.5a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1V13Zm3.5-5.5a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-10Zm3.5 3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-7Z" />
    </Icon>
  );
}

export function SolidDashboard({ className }) {
  return (
    <Icon className={className}>
      <rect x="3" y="3" width="8" height="10" rx="2.2" />
      <rect x="13" y="3" width="8" height="6" rx="2.2" />
      <rect x="13" y="11" width="8" height="10" rx="2.2" />
      <rect x="3" y="15" width="8" height="6" rx="2.2" />
    </Icon>
  );
}

export function SolidCart({ className }) {
  return (
    <Icon className={className}>
      <path d="M2.25 3.5a1 1 0 0 1 1-1h1.63a1.75 1.75 0 0 1 1.71 1.38L7.1 6h12.64a1.75 1.75 0 0 1 1.69 2.2l-1.56 5.83A2.75 2.75 0 0 1 17.22 16H9.07a2.75 2.75 0 0 1-2.68-2.14L4.7 4.75H3.25a1 1 0 0 1-1-1.25Z" />
      <circle cx="9.25" cy="19.5" r="2" />
      <circle cx="17.25" cy="19.5" r="2" />
    </Icon>
  );
}

export function SolidPackage({ className }) {
  return (
    <Icon className={className}>
      <path d="M12.92 2.27a2 2 0 0 0-1.84 0L3.9 5.95l8.1 4.1 8.1-4.1-7.18-3.68Z" />
      <path d="M2.75 7.42v8.28a2 2 0 0 0 1.09 1.78l7.28 3.74v-9.65L2.75 7.42Z" />
      <path d="M21.25 7.42l-8.37 4.15v9.65l7.28-3.74a2 2 0 0 0 1.09-1.78V7.42Z" />
    </Icon>
  );
}

export function SolidUsers({ className }) {
  return (
    <Icon className={className}>
      <circle cx="9" cy="8" r="4" />
      <path d="M2.25 19.25c0-3.17 2.86-5.5 6.75-5.5s6.75 2.33 6.75 5.5v.5A1.25 1.25 0 0 1 14.5 21h-11a1.25 1.25 0 0 1-1.25-1.25v-.5Z" />
      <circle cx="17" cy="9" r="3" />
      <path d="M17.2 14.1c2.6.28 4.55 2.08 4.55 4.75v.9a1.25 1.25 0 0 1-1.25 1.25h-3.12c.24-.42.37-.9.37-1.42v-.33c0-2-.7-3.78-1.9-5.05.44-.07.9-.1 1.35-.1Z" />
    </Icon>
  );
}

export function SolidTruck({ className }) {
  return (
    <Icon className={className}>
      <path d="M2 6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10H2V6Z" />
      <path d="M16.5 8.5H19a2 2 0 0 1 1.6.8l1.6 2.13a2 2 0 0 1 .4 1.2V16h-6.1V8.5Z" />
      <circle cx="6.5" cy="18.25" r="2.75" />
      <circle cx="17.75" cy="18.25" r="2.75" />
    </Icon>
  );
}

export function SolidFileText({ className }) {
  return (
    <Icon className={className}>
      <path d="M6 2.5A2.5 2.5 0 0 0 3.5 5v14A2.5 2.5 0 0 0 6 21.5h12a2.5 2.5 0 0 0 2.5-2.5V8.8a2 2 0 0 0-.59-1.41l-4.3-4.3A2 2 0 0 0 14.2 2.5H6Zm8 1.9V7.5a1 1 0 0 0 1 1h3.1L14 4.4ZM7.5 11.25a.9.9 0 0 1 .9-.9h7.2a.9.9 0 0 1 0 1.8H8.4a.9.9 0 0 1-.9-.9Zm0 3.5a.9.9 0 0 1 .9-.9h7.2a.9.9 0 0 1 0 1.8H8.4a.9.9 0 0 1-.9-.9Zm0 3.5a.9.9 0 0 1 .9-.9h4.4a.9.9 0 0 1 0 1.8H8.4a.9.9 0 0 1-.9-.9Z" />
    </Icon>
  );
}

export function SolidSettings({ className }) {
  return (
    <Icon className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10.42 2.25a1.5 1.5 0 0 0-1.47 1.2l-.33 1.65a7.4 7.4 0 0 0-1.7.98l-1.57-.55a1.5 1.5 0 0 0-1.79.66L2.02 8.85a1.5 1.5 0 0 0 .32 1.89l1.25 1.07a7.8 7.8 0 0 0 0 1.96l-1.25 1.07a1.5 1.5 0 0 0-.32 1.89l1.54 2.66a1.5 1.5 0 0 0 1.79.66l1.57-.55c.52.4 1.1.73 1.7.98l.33 1.65a1.5 1.5 0 0 0 1.47 1.2h3.16a1.5 1.5 0 0 0 1.47-1.2l.33-1.65a7.4 7.4 0 0 0 1.7-.98l1.57.55a1.5 1.5 0 0 0 1.79-.66l1.54-2.66a1.5 1.5 0 0 0-.32-1.89l-1.25-1.07a7.8 7.8 0 0 0 0-1.96l1.25-1.07a1.5 1.5 0 0 0 .32-1.89l-1.54-2.66a1.5 1.5 0 0 0-1.79-.66l-1.57.55a7.4 7.4 0 0 0-1.7-.98l-.33-1.65a1.5 1.5 0 0 0-1.47-1.2h-3.16ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"
      />
    </Icon>
  );
}

export function SolidLogOut({ className }) {
  return (
    <Icon className={className}>
      <path d="M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6a1 1 0 1 0 0-2H5V5h6a1 1 0 1 0 0-2H5Z" />
      <path d="M16.3 7.3a1 1 0 0 1 1.4 0l4 4a1 1 0 0 1 0 1.4l-4 4a1 1 0 1 1-1.4-1.4L18.58 13H10a1 1 0 1 1 0-2h8.59l-2.3-2.3a1 1 0 0 1 0-1.4Z" />
    </Icon>
  );
}

export function SolidMore({ className }) {
  return (
    <Icon className={className}>
      <rect x="4" y="4" width="6.5" height="6.5" rx="2" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="2" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="2" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" />
    </Icon>
  );
}

export function SolidList({ className }) {
  return (
    <Icon className={className}>
      <rect x="3" y="4.5" width="3.2" height="3.2" rx="1" />
      <rect x="8.5" y="5" width="12.5" height="2.2" rx="1" />
      <rect x="3" y="10.4" width="3.2" height="3.2" rx="1" />
      <rect x="8.5" y="10.9" width="12.5" height="2.2" rx="1" />
      <rect x="3" y="16.3" width="3.2" height="3.2" rx="1" />
      <rect x="8.5" y="16.8" width="12.5" height="2.2" rx="1" />
    </Icon>
  );
}

export function SolidPlusCircle({ className }) {
  return (
    <Icon className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm1 5.5a1 1 0 1 0-2 0v3H8a1 1 0 1 0 0 2h3v3a1 1 0 1 0 2 0v-3h3a1 1 0 1 0 0-2h-3V8Z"
      />
    </Icon>
  );
}

export function SolidLayers({ className }) {
  return (
    <Icon className={className}>
      <path d="M12 2.5 2.5 7.5 12 12.5l9.5-5L12 2.5Z" />
      <path d="m2.5 12 9.5 5 9.5-5-2.1-1.1L12 14.8l-7.4-3.9L2.5 12Z" />
      <path d="m2.5 16.5 9.5 5 9.5-5-2.1-1.1L12 19.3l-7.4-3.9-2.1 1.1Z" />
    </Icon>
  );
}

export function SolidActivity({ className }) {
  return (
    <Icon className={className}>
      <path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm-1.1 5.1a1 1 0 0 1 1.9.15l1.35 5.4.85-1.7a1 1 0 0 1 .9-.55H18a1 1 0 1 1 0 2h-1.48l-1.57 3.15a1 1 0 0 1-1.87-.2l-1.28-5.1-1 3a1 1 0 0 1-.95.68H6a1 1 0 1 1 0-2h3.12l1.78-5.33Z" />
    </Icon>
  );
}

export function SolidPrinter({ className }) {
  return (
    <Icon className={className}>
      <path d="M6.5 3A1.5 1.5 0 0 1 8 1.5h8A1.5 1.5 0 0 1 17.5 3v4h-11V3Z" />
      <path d="M4.5 8.5A2.5 2.5 0 0 0 2 11v5a2 2 0 0 0 2 2h2.5v2.5A1.5 1.5 0 0 0 8 22h8a1.5 1.5 0 0 0 1.5-1.5V18H20a2 2 0 0 0 2-2v-5a2.5 2.5 0 0 0-2.5-2.5h-15Zm3.5 6h8v5.5H8v-5.5Z" />
    </Icon>
  );
}

export function SolidCalendar({ className }) {
  return (
    <Icon className={className}>
      <path d="M7.5 2a1 1 0 0 1 1 1v1h7V3a1 1 0 1 1 2 0v1H19a2.5 2.5 0 0 1 2.5 2.5V9h-19V6.5A2.5 2.5 0 0 1 5 4h1.5V3a1 1 0 0 1 1-1Z" />
      <path d="M2.5 10.5h19V19A2.5 2.5 0 0 1 19 21.5H5A2.5 2.5 0 0 1 2.5 19v-8.5Zm4.5 3a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z" />
    </Icon>
  );
}

export function SolidFileCheck({ className }) {
  return (
    <Icon className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6 2.5A2.5 2.5 0 0 0 3.5 5v14A2.5 2.5 0 0 0 6 21.5h12a2.5 2.5 0 0 0 2.5-2.5V8.8a2 2 0 0 0-.59-1.41l-4.3-4.3A2 2 0 0 0 14.2 2.5H6Zm9.7 9.2a1 1 0 0 0-1.4-1.4L11 13.59l-1.3-1.3a1 1 0 1 0-1.4 1.42l2 2a1 1 0 0 0 1.4 0l4-4Z"
      />
    </Icon>
  );
}

export function SolidPalette({ className }) {
  return (
    <Icon className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.5C6.75 2.5 2.5 6.75 2.5 12s4.25 9.5 9.5 9.5c1.1 0 1.95-.9 1.95-1.98 0-.5-.19-.96-.5-1.31a1.65 1.65 0 0 1 1.24-2.74h1.61c2.87 0 5.2-2.32 5.2-5.17 0-4.31-4.25-7.8-9.5-7.8ZM7.5 12a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8Zm3-3.6a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8Zm4.2.5a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8Zm2.8 3.6a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8Z"
      />
    </Icon>
  );
}

export function SolidShield({ className }) {
  return (
    <Icon className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.2a1.5 1.5 0 0 0-.65.15L4.4 5.55A1.5 1.5 0 0 0 3.5 6.9v5.35c0 4.66 3.16 8.33 8.03 9.7a1.7 1.7 0 0 0 .94 0c4.87-1.37 8.03-5.04 8.03-9.7V6.9a1.5 1.5 0 0 0-.9-1.35l-6.95-3.2A1.5 1.5 0 0 0 12 2.2Zm3.7 7.6a1 1 0 0 0-1.4-1.4L11 11.69l-1.3-1.3a1 1 0 1 0-1.4 1.42l2 2a1 1 0 0 0 1.4 0l4-4Z"
      />
    </Icon>
  );
}

export function SolidClose({ className }) {
  return (
    <Icon className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19ZM8.3 8.3a1 1 0 0 1 1.4 0L12 10.59l2.3-2.3a1 1 0 1 1 1.4 1.42L13.41 12l2.3 2.3a1 1 0 0 1-1.42 1.4L12 13.41l-2.3 2.3a1 1 0 0 1-1.4-1.42L10.59 12l-2.3-2.3a1 1 0 0 1 0-1.4Z"
      />
    </Icon>
  );
}

export function SolidPanelToggle({ className }) {
  return (
    <Icon className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5 3.5A2.5 2.5 0 0 0 2.5 6v12A2.5 2.5 0 0 0 5 20.5h14a2.5 2.5 0 0 0 2.5-2.5V6A2.5 2.5 0 0 0 19 3.5H5ZM14.5 5.5H5a.5.5 0 0 0-.5.5v12a.5.5 0 0 0 .5.5h9.5v-13Z"
      />
    </Icon>
  );
}
