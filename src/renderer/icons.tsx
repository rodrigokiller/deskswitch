import type { ReactNode } from "react";

// Own icon set: 16 px grid, 1.5 px stroke, square terminals.
function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      {children}
    </svg>
  );
}

// The switch: a round pivot sends the line to one of two screens, and the linked screen is lit. Same 32-unit drawing as
// the app and tray icons (scripts/icon.mjs). The opening moves the line between the screens (.boot in controls.css).
export function Mark() {
  return (
    <svg className="mark" width="22" height="22" viewBox="0 0 32 32" aria-hidden="true">
      <path className="mark-line" d="M2 16H8C12 16 12.5 9.25 16.5 9.25H18" />
      <circle className="mark-solid" cx="8" cy="16" r="3.3" />
      <rect className="mark-solid mark-top" x="17" y="5" width="13" height="8.5" rx="2.4" />
      <rect className="mark-solid mark-bottom" x="17" y="18.5" width="13" height="8.5" rx="2.4" />
    </svg>
  );
}

export const icons = {
  clock: (
    <Icon>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 4.5V8l2.5 1.75" />
    </Icon>
  ),
  monitors: (
    <Icon>
      <path d="M1.75 2.75h12.5v8.5H1.75zM5.5 14.25h5M8 11.25v3" />
    </Icon>
  ),
  profiles: (
    <Icon>
      <path d="M1.5 4.5h4M9 4.5h5.5M1.5 11.5h6.5M11.5 11.5h3" />
      <path d="M5.5 2.75H9v3.5H5.5zM8 9.75h3.5v3.5H8z" />
    </Icon>
  ),
  diagnostics: (
    <Icon>
      <path d="M1 8.5h3l2-5 3.5 9.5 2-4.5H15" strokeLinejoin="round" />
    </Icon>
  ),
  settings: (
    <Icon>
      <circle cx="8" cy="8" r="5.1" strokeWidth="2.4" strokeDasharray="2 2.005" />
      <circle cx="8" cy="8" r="3.6" />
    </Icon>
  ),
  refresh: (
    <Icon>
      <path d="M13.25 8a5.25 5.25 0 1 1-1.6-3.77M13.5 1.75v3h-3" />
    </Icon>
  ),
  info: (
    <Icon>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 7v4.5M8 4.25v1.5" />
    </Icon>
  ),
  // A version coming down into the tray: check for updates.
  update: (
    <Icon size={14}>
      <path d="M8 1.75v8.5M4.25 6.75 8 10.5l3.75-3.75M2 11.25v3h12v-3" />
    </Icon>
  ),
  external: (
    <Icon size={12}>
      <path d="M9 2h5v5M13.75 2.25 7.5 8.5M11.5 9.5v4.5H2V4.5h4.5" />
    </Icon>
  ),
  copy: (
    <Icon size={14}>
      <path d="M5.25 5.25h8.5v8.5h-8.5zM10.75 5.25v-3h-8.5v8.5h3" />
    </Icon>
  ),
  bolt: (
    <Icon>
      <path d="M9.25 1.5 3.5 9h4l-1 5.5L12.5 7h-4z" strokeLinejoin="round" />
    </Icon>
  ),
  arrow: (
    <Icon size={14}>
      <path d="M2 8h11M9 4l4 4-4 4" />
    </Icon>
  ),
  // The turn of a row that opens what waits behind it.
  chevron: (
    <Icon size={14}>
      <path d="M6 3.5 10.5 8 6 12.5" />
    </Icon>
  ),
  // Back and forward through the places the window showed.
  back: (
    <Icon size={14}>
      <path d="M14 8H3M7 4 3 8l4 4" />
    </Icon>
  ),
  forward: (
    <Icon size={14}>
      <path d="M2 8h11M9 4l4 4-4 4" />
    </Icon>
  ),
  search: (
    <Icon size={14}>
      <circle cx="6.75" cy="6.75" r="4.5" />
      <path d="M10 10l4 4" />
    </Icon>
  ),
  // An arrow entering a bracket: bring in from another computer.
  bringIn: (
    <Icon>
      <path d="M9.25 2.75h4v10.5h-4M2 8h8.25M7.25 5l3 3-3 3" />
    </Icon>
  ),
  check: (
    <Icon size={12}>
      <path d="M3.25 8.5l3 3 6.5-7" />
    </Icon>
  ),
  plus: (
    <Icon>
      <path d="M8 2.75v10.5M2.75 8h10.5" />
    </Icon>
  ),
  // Two slider rails with their knobs: picture levels.
  sliders: (
    <Icon size={14}>
      <path d="M2 4.5h12M2 11.5h12" />
      <rect x="4" y="2.5" width="3" height="4" fill="var(--panel)" />
      <rect x="9" y="9.5" width="3" height="4" fill="var(--panel)" />
    </Icon>
  ),
  // A lamp with its rays: brightness.
  sun: (
    <Icon size={12}>
      <circle cx="8" cy="8" r="2.75" />
      <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.4 1.4M11.55 11.55l1.4 1.4M3.05 12.95l1.4-1.4M11.55 4.45l1.4-1.4" />
    </Icon>
  ),
  // Half lit, half dark: contrast.
  contrast: (
    <Icon size={12}>
      <circle cx="8" cy="8" r="5.75" />
      <path d="M8 2.25v11.5A5.75 5.75 0 0 0 8 2.25z" fill="currentColor" stroke="none" />
    </Icon>
  ),
  // An open eye: Keep awake. The pupil fills while the computer is held awake.
  eye: (
    <Icon>
      <path d="M1.25 8S3.75 3.5 8 3.5 14.75 8 14.75 8 12.25 12.5 8 12.5 1.25 8 1.25 8z" strokeLinejoin="round" />
      <circle className="eye-pupil" cx="8" cy="8" r="2" />
    </Icon>
  ),
  close: (
    <Icon size={12}>
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
    </Icon>
  ),
  pencil: (
    <Icon size={14}>
      <path d="M2.5 13.5v-3l8-8 3 3-8 8zM8.75 4.25l3 3" strokeLinejoin="round" />
    </Icon>
  ),
};
