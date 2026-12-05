/** Stroke icons, drawn on a 24-unit grid in the current text colour. Tools TradingView also has are redrawn by hand after its icons (a ring on each anchor), not copied from its files. */

/** A ring of radius 2, drawn from its left edge: the anchor point of a drawing tool. */
const O = 'a2 2 0 1 0 4 0 2 2 0 1 0-4 0';

const PATHS = {
  pointer: 'M12 3v6M12 15v6M3 12h6M15 12h6',
  path: `M6 17l3-7M11 10l3 4M16 13l5-9M3 19${O}M8 8${O}M13 15${O}`,
  trendline: `M7 17L17 7M3 19${O}M17 5${O}`,
  horizontal: `M3 12h7M14 12h7M10 12${O}`,
  vertical: `M12 3v7M12 14v7M10 12${O}`,
  cross: `M12 3v7M12 14v7M3 12h7M14 12h7M10 12${O}`,
  trendray: `M7 17l4-4M15 9l6-6M3 19${O}M11 11${O}`,
  extended: `M2 22l4-4M10 14l4-4M18 6l4-4M6 16${O}M14 8${O}`,
  infoline: `M7 15l6-6M19 13h.01M19 17v4M3 17${O}M13 7${O}`,
  angle: `M7 17L17 7M7 19h14M13 19a8 8 0 0 0-2.3-5.7M3 19${O}M17 5${O}`,
  ray: `M7 12h14M3 12${O}`,
  rect: `M7 7h12v8M17 17H5V9M3 7${O}M17 17${O}`,
  fib: `M3 5h14M3 9.5h18M3 14.5h18M7 19h14M17 5${O}M3 19${O}`,
  channel: `M7 12l8-6M7 20l14-9M3 13${O}M15 5${O}`,
  magnet: 'M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4',
  text: 'M5 8V5h14v3M12 5v14M9 19h6',
  measure: 'M3 16.5L16.5 3 21 7.5 7.5 21zM5.25 14.25l1.2 1.2M7.5 12l2 2M9.75 9.75l1.2 1.2M12 7.5l2 2M14.25 5.25l1.2 1.2',
  long: `M5 13V4h14v9M5 17v3h14v-3M7 15h10M3 15${O}M17 15${O}`,
  short: `M5 11v9h14v-9M5 7V4h14v3M7 9h10M3 9${O}M17 9${O}`,
  brush: 'M3 20h7.5a4 4 0 1 0-3.9-4.9C6 17.3 4.7 18.9 3 20zM13.5 13l7-8.5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  eraser: 'M9 20h11M4 15l9-9 6 6-8 8H9z',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  eyeOff: 'M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3 3.6M6.5 7.6C3.8 9.2 2 12 2 12s3.5 6 10 6a9.7 9.7 0 0 0 4.5-1.1',
  close: 'M6 6l12 12M18 6L6 18',
  menu: 'M3 6h18M3 12h18M3 18h18',
  plus: 'M12 5v14M5 12h14',
  section: 'M4 6h16M4 6v12M9 12h11M9 18h11',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.8-4.8',
  chevron: 'M6 9l6 6 6-6',
  chevronRight: 'M9 6l6 6-6 6',
  vrvp: `M5 3v14M19 7v14M5 6h7M5 10h11M5 14h5M3 19${O}M17 5${O}`,
  profile: 'M4 4v16M4 6h9M4 10h14M4 14h7M4 18h11',
  lineChart: 'M3 17l5-6 4 3 8-9M3 21h18',
  splitRight: 'M4 5h16v14H4zM12 5v14',
  splitDown: 'M4 5h16v14H4zM4 12h16',
  settings: 'M7.7 4.3h8.6l4.3 7.7-4.3 7.7H7.7L3.4 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  command: 'M4 7l5 5-5 5M11 17h9',
  indicators: 'M14.5 6.5a2.5 2.5 0 0 0-5 0v11a2.5 2.5 0 0 1-5 0M6.5 10H13M14.5 14.5l5 5M19.5 14.5l-5 5',
  reset: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM7 7h4M7 17h4',
  up: 'M6 15l6-6 6 6',
  alarm: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M3.5 6.5l3-3M20.5 6.5l-3-3',
  camera: 'M3 8h3.5L8 5.5h8L17.5 8H21v11H3zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  sort: 'M7 4v16M4 17l3 3 3-3M14 6h6M14 11h4M14 16h2',
  down: 'M6 9l6 6 6-6',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C11 4.5 8.5 3 7.2 4.3S8.5 7 12 7zM12 7c1-2.5 3.5-4 4.8-2.7S15.5 7 12 7z',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  star: 'M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z',
  user: 'M20 21v-1.5a4.5 4.5 0 0 0-4.5-4.5h-7A4.5 4.5 0 0 0 4 19.5V21M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  send: 'M21 3L10 14M21 3l-6.5 18-4.5-7-7-4.5z',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  folder: 'M3 6h6l2 2h10v11H3z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  droplet: 'M12 3l5.5 5.5a7.8 7.8 0 1 1-11 0z',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon(props: { name: IconName; size?: number; stroke?: number; fill?: boolean }) {
  return (
    <svg
      width={props.size ?? 14}
      height={props.size ?? 14}
      viewBox="0 0 24 24"
      fill={props.fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      stroke-width={props.stroke ?? 1.8}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[props.name]} />
    </svg>
  );
}
