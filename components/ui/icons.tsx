import type { ReactNode, SVGProps } from "react";

const SHAPES = {
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  history: <><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5L4.5 8.8M4.5 4.5v4.3h4.3" /><path d="M12 8v4.3l2.8 1.7" /></>,
  undo: <path d="M8.5 5 4 9.5 8.5 14M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" />,
  sidebar: <><rect x="3.5" y="5" width="17" height="14" rx="3" /><path d="M9.5 5v14" /></>,
  dense: <path d="M4 5.5h16M4 9.8h16M4 14.2h16M4 18.5h16" />,
  lock: <><rect x="5.5" y="10.5" width="13" height="9" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  alert: <><path d="M12 8.5v4.5m0 3.2v.1" /><path d="M10.4 4.8 3.3 17a1.9 1.9 0 0 0 1.6 2.8h14.2a1.9 1.9 0 0 0 1.6-2.8L13.6 4.8a1.9 1.9 0 0 0-3.2 0Z" /></>,
  person: <><circle cx="12" cy="8.5" r="3.7" /><path d="M5 19.5c.8-3.6 3.4-5.4 7-5.4s6.2 1.8 7 5.4" /></>,
  flask: <path d="M9.5 4h5M10.5 4v5.5L5.4 17.8A1.5 1.5 0 0 0 6.7 20h10.6a1.5 1.5 0 0 0 1.3-2.2L13.5 9.5V4M8 15h8" />,
  note: <><circle cx="8" cy="17" r="2.6" /><path d="M10.6 17V6.2l7.6-1.7v10.3" /><circle cx="15.6" cy="14.8" r="2.6" /></>,
  sort: <path d="M7 5v14m0 0-3-3m3 3 3-3M13 7h7M13 12h5M13 17h3" />,
  chevron: <path d="m9.5 6 6 6-6 6" />,
  send: <path d="M4 12h15m-6-6 6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof SHAPES;

/** Decorative: whatever it sits in needs its own name. */
export function Icon({ name, size = 18, ...rest }: { name: IconName; size?: number } & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {SHAPES[name]}
    </svg>
  );
}
