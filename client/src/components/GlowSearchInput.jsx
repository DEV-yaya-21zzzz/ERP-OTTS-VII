import React, { forwardRef } from 'react';
import { Search } from 'lucide-react';

/**
 * Accessible RTL search input with optional inline action element.
 */
const GlowSearchInput = forwardRef(function GlowSearchInput(
  {
    value,
    onChange,
    onKeyDown,
    placeholder = 'ابحث…',
    className = '',
    rightElement = null,
    autoFocus = false,
    ...props
  },
  ref
) {
  return (
    <div
      className={`flex min-h-11 w-full items-center gap-2.5 rounded-[var(--radius-control)] border border-input bg-card px-3.5 py-2 text-sm shadow-xs transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 ${className}`}
    >
      <Search className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      <input
        ref={ref}
        type="text"
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        {...props}
      />
      {rightElement && (
        <div className="flex shrink-0 items-center">{rightElement}</div>
      )}
    </div>
  );
});

export default GlowSearchInput;
