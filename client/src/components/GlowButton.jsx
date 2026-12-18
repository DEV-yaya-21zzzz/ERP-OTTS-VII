import React from 'react';

/**
 * Primary Apple-pill action button (Action Blue #0066cc, 9999px pill, 0.95 press scale, zero glow).
 */
export default function GlowButton({
  children,
  onClick,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-transform duration-150 hover:opacity-95 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:bg-muted disabled:text-muted-foreground ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
