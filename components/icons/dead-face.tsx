import type { SVGProps } from 'react'

/** Carinha "X_X" no mesmo traço dos ícones lucide (24px, stroke 2, pontas arredondadas). */
export function DeadFace(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m7.5 8.5 3 3" />
      <path d="m10.5 8.5-3 3" />
      <path d="m13.5 8.5 3 3" />
      <path d="m16.5 8.5-3 3" />
      <path d="M8.5 16.5h7" />
    </svg>
  )
}
