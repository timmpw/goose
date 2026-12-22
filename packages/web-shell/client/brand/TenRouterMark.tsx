/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

export const TEN_ROUTER_MARK_PATHS = [
  'M0 29 55 0H102V246H40V64L0 84Z',
  'M227 246H196C154 246 120 212 120 170V76C120 34 154 0 196 0H292C334 0 368 34 368 76V170C368 212 334 246 292 246H259V190H288C301 190 312 179 312 166V80C312 67 301 56 288 56H200C187 56 176 67 176 80V166C176 179 187 190 200 190H227Z',
] as const;

/**
 * The 10Router "10" monogram. It paints with `currentColor`, so the caller
 * sets the colour — `var(--brand)` everywhere the mark stands for the product.
 * Inlined because the Web Shell CSP blocks remote images.
 */
export function TenRouterMark() {
  return (
    <svg
      data-testid="brand-mark"
      viewBox="0 0 368 246"
      fill="currentColor"
      aria-hidden="true"
    >
      {TEN_ROUTER_MARK_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
