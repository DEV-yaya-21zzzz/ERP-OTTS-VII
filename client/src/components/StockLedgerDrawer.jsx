import { useEffect, useState } from 'react';
import { History, X } from 'lucide-react';
import { api } from '../lib/api';
import { number } from '../lib/format';
import {
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_SUCCESS_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
} from '../lib/ui';

const REASON_LABELS = {
  initial: 'رصيد افتتاحي',
  manual: 'تعديل بطاقة المنتج',
  sale: 'فاتورة بيع',
  return: 'مرتجع / إلغاء',
  purchase: 'فاتورة شراء (مورد)',
  adjustment: 'تسوية مخزون',
  inventory_count: 'جرد فعلي',
  damage: 'تلف / إتلاف',
  loss: 'عجز / فقدان',
  restock: 'إدخال يدوي',
  scan_restock: 'تزويد بالمسح المتواصل',
  pos_quick_add: 'إضافة سريعة من POS',
  import: 'استيراد CSV/Excel',
};

export default function StockLedgerDrawer({ product, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.products
      .movements(product.id)
      .then(setData)
      .catch(() => setData({ movements: [] }))
      .finally(() => setLoading(false));
  }, [product.id]);

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[88vh] w-full max-w-3xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <History className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <div>
              <h2 className="text-base font-semibold text-foreground">سجل حركة المخزون — {product.name}</h2>
              <p className="num-tabular text-xs text-muted-foreground">
                الرصيد الحالي: {number(product.stock_quantity)} {product.unit || 'قطعة'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">جارٍ تحميل السجل…</p>
          ) : !data?.movements?.length ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              لا توجد حركات مخزون مسجلة لهذا الصنف بعد.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-border bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">التاريخ</th>
                    <th className="px-3.5 py-2.5 font-semibold">العملية</th>
                    <th className="px-3.5 py-2.5 font-semibold">التغيير</th>
                    <th className="px-3.5 py-2.5 font-semibold">قبل ← بعد</th>
                    <th className="px-3.5 py-2.5 font-semibold">المستخدم</th>
                    <th className="px-3.5 py-2.5 font-semibold">ملاحظة / المرجع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.movements.map((m) => (
                    <tr key={m.id} className="hover:bg-transparent">
                      <td className="num-tabular px-3.5 py-2.5 text-muted-foreground">{m.created_at}</td>
                      <td className="px-3.5 py-2.5 font-medium text-foreground">
                        {REASON_LABELS[m.reason] || m.reason}
                      </td>
                      <td className="num-tabular px-3.5 py-2.5">
                        <span className={m.delta > 0 ? BADGE_SUCCESS_CLS : m.delta < 0 ? BADGE_DANGER_CLS : BADGE_NEUTRAL_CLS}>
                          {m.delta > 0 ? `+${number(m.delta)}` : number(m.delta)}
                        </span>
                      </td>
                      <td className="num-tabular px-3.5 py-2.5 text-muted-foreground">
                        {number(m.prev_qty)} → <strong className="text-foreground">{number(m.new_qty)}</strong>
                      </td>
                      <td className="px-3.5 py-2.5 text-muted-foreground">
                        {m.user_name || 'النظام'}
                      </td>
                      <td className="px-3.5 py-2.5 text-muted-foreground">
                        {m.note || m.ref_id || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
