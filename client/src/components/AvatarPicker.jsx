import { useRef, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import EntityAvatar from './EntityAvatar';
import { SECONDARY_BTN_CLS } from '../lib/ui';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('تعذر فتح ملف الصورة'));
    reader.readAsDataURL(file);
  });
}

function renderSquareDataUrl(img, maxDim, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = maxDim;
  canvas.height = maxDim;
  const ctx = canvas.getContext('2d');

  // Center-crop to square so profile photos always frame cleanly without distortion
  const side = Math.min(img.width, img.height);
  const sx = Math.max(0, Math.floor((img.width - side) / 2));
  const sy = Math.max(0, Math.floor((img.height - side) / 2));

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, maxDim, maxDim);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, maxDim, maxDim);

  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) return webp;
  return canvas.toDataURL('image/jpeg', quality);
}

export default function AvatarPicker({
  name = '',
  value = '',
  onChange,
  onError,
  size = 'xl',
  disabled = false,
}) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      onError?.('يرجى اختيار صورة بصيغة JPG أو PNG أو WebP فقط');
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      onError?.('حجم الصورة الأصلي يجب ألا يتجاوز 15 ميغابايت');
      return;
    }

    setBusy(true);
    onError?.('');
    try {
      const img = await loadImageElement(file);
      const avatarUrl = renderSquareDataUrl(img, 400, 0.78);
      const avatarThumb = renderSquareDataUrl(img, 96, 0.7);
      onChange?.({ avatar_url: avatarUrl, avatar_thumb: avatarThumb });
    } catch (err) {
      onError?.(err.message || 'تعذر معالجة الصورة');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="relative">
        <EntityAvatar src={value} name={name} size={size} />
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
          aria-label="تغيير صورة البروفايل"
          title="تغيير صورة البروفايل"
          className="absolute -bottom-1 -end-1 grid h-8 w-8 place-items-center rounded-full border border-border bg-card text-primary shadow-sm transition-transform hover:bg-muted active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
          ) : (
            <Camera className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => inputRef.current?.click()}
            className={`${SECONDARY_BTN_CLS} min-h-9 px-3.5 py-1.5 text-xs`}
          >
            <Camera className="h-3.5 w-3.5" strokeWidth={1.75} />
            {value ? 'تغيير الصورة' : 'رفع صورة'}
          </button>
          {value && (
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => onChange?.({ avatar_url: '', avatar_thumb: '' })}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-3 py-1.5 text-xs font-semibold text-destructive transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} /> حذف
            </button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          اختياري · تُضغط تلقائياً إلى 400×400 (WebP/JPG) داخل قاعدة البيانات
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFile}
      />
    </div>
  );
}
