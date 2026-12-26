import { useEffect, useState } from 'react';

const SIZE_CLASSES = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-22 w-22 text-2xl',
};

function getInitials(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return '؟';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export default function EntityAvatar({
  src,
  name = '',
  size = 'md',
  shape = 'circle',
  className = '',
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const shapeCls = shape === 'rounded' ? 'rounded-[var(--radius-card)]' : 'rounded-full';
  const sz = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const showImg = Boolean(src) && !failed;

  return (
    <div
      className={`relative grid shrink-0 place-items-center overflow-hidden border border-border bg-accent font-bold text-accent-foreground select-none ${shapeCls} ${sz} ${className}`}
      aria-label={name || 'صورة الملف'}
    >
      {showImg ? (
        <img
          src={src}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{getInitials(name)}</span>
      )}
    </div>
  );
}
