import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_PRIMARY_CLS,
  BADGE_SUCCESS_CLS,
  CARD_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import GlowButton from '../components/GlowButton';
import GlowSearchInput from '../components/GlowSearchInput';
import EntityAvatar from '../components/EntityAvatar';
import CustomerModal from '../components/CustomerModal';
import ConfirmDialog from '../components/ConfirmDialog';

const TIER_LABELS = {
  retail: 'تجزئة',
  half_wholesale: 'نصف جملة',
  wholesale: 'جملة',
};

export default function Customers() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [summary, setSummary] = useState({
    totalCount: 0,
    debtCount: 0,
    advanceCount: 0,
    totalDebt: 0,
    totalAdvance: 0,
    totalSpent: 0,
  });
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createModal, setCreateModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.customers.list({
        search,
        paginated: '1',
        page,
        limit: 40,
        ...(filterMode === 'debt' ? { hasDebt: '1' } : {}),
        ...(filterMode === 'advance' ? { hasAdvance: '1' } : {}),
      });
      if (Array.isArray(res)) {
        setCustomers(res);
        setTotal(res.length);
        setPages(1);
      } else {
        setCustomers(res.items || []);
        setTotal(res.total || 0);
        setPages(res.pages || 1);
        if (res.summary) setSummary(res.summary);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, filterMode, page]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await api.customers.remove(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className={`${CARD_CLS} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">إجمالي الزبائن</span>
            <Users className="h-4 w-4 text-primary" strokeWidth={1.75} />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(summary.totalCount)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">الديون المستحقة (الكارني)</span>
            <Wallet className="h-4 w-4 text-destructive" strokeWidth={1.75} />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-destructive">{currency(summary.totalDebt)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">تسبيقات / رصيد دائن</span>
            <Wallet className="h-4 w-4 text-success" strokeWidth={1.75} />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-success">{currency(summary.totalAdvance)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">إجمالي مشتريات الزبائن</span>
            <Users className="h-4 w-4 text-primary" strokeWidth={1.75} />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{currency(summary.totalSpent)}</p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] flex-1">
          <GlowSearchInput
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="ابحث بالاسم أو الكود CL أو الهاتف أو الولاية أو NIF/RC…"
          />
        </div>
        <div className={SEGMENT_WRAP_CLS}>
          <button
            type="button"
            onClick={() => { setPage(1); setFilterMode('all'); }}
            className={segmentBtnCls(filterMode === 'all')}
          >
            الكل ({number(summary.totalCount)})
          </button>
          <button
            type="button"
            onClick={() => { setPage(1); setFilterMode('debt'); }}
            className={segmentBtnCls(filterMode === 'debt')}
          >
            عليهم ديون ({number(summary.debtCount)})
          </button>
          <button
            type="button"
            onClick={() => { setPage(1); setFilterMode('advance'); }}
            className={segmentBtnCls(filterMode === 'advance')}
          >
            تسبيق / دائن ({number(summary.advanceCount)})
          </button>
        </div>
        <GlowButton onClick={() => setCreateModal(true)}>
          <Plus className="h-4 w-4" strokeWidth={1.75} /> إضافة زبون
        </GlowButton>
      </div>

      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

      {/* Table */}
      <div className={`overflow-x-auto ${CARD_CLS}`}>
        {customers.length === 0 && !loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Users className="mb-2 h-8 w-8" strokeWidth={1.75} />
            <p className="font-semibold text-foreground">لا يوجد زبائن مطابقون</p>
            <p className="mt-1 text-xs">أضف زبائنك مع صورهم ودفتر الكريدي والتسبيق وسجل المشتريات</p>
          </div>
        ) : (
          <table className="w-full min-w-[780px] text-start text-sm">
            <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th className="px-3.5 py-3 font-semibold">الزبون / البروفايل</th>
                <th className="px-3 py-3 font-semibold">الهاتف / الولاية</th>
                <th className="px-3 py-3 font-semibold">الفئة والجبائية</th>
                <th className="px-3 py-3 font-semibold">المشتريات</th>
                <th className="px-3 py-3 font-semibold">الرصيد</th>
                <th className="px-3 py-3 font-semibold">النقاط</th>
                <th className="px-3.5 py-3 text-end font-semibold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {customers.map((c) => {
                const overLimit = c.credit_limit > 0 && c.balance_due >= c.credit_limit;
                return (
                  <tr
                    key={c.id}
                    onClick={() => navigate(`/customers/${c.id}`)}
                    className="cursor-pointer transition-colors hover:bg-transparent"
                  >
                    <td className="px-3.5 py-3">
                      <div className="flex items-center gap-2.5">
                        <EntityAvatar src={c.avatar_thumb} name={c.name} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="max-w-[140px] truncate font-semibold text-foreground">{c.name}</p>
                            {c.code && <span className="num-tabular shrink-0 whitespace-nowrap font-mono text-xs text-muted-foreground">{c.code}</span>}
                          </div>
                          <p className="num-tabular whitespace-nowrap text-xs text-muted-foreground">{number(c.invoice_count)} فواتير</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      <p dir="ltr" className="num-tabular inline-block whitespace-nowrap">{c.phone || '—'}</p>
                      {c.wilaya && <p className="max-w-[130px] truncate">{c.wilaya}{c.commune ? ` · ${c.commune}` : ''}</p>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className={`${BADGE_NEUTRAL_CLS} whitespace-nowrap`}>{TIER_LABELS[c.price_tier] || 'تجزئة'}</span>
                      {c.nif && <p dir="ltr" className="num-tabular mt-1 block whitespace-nowrap text-xs text-muted-foreground">NIF: {c.nif}</p>}
                    </td>
                    <td className="num-tabular whitespace-nowrap px-3 py-3 text-xs font-semibold text-foreground">
                      {currency(c.total_spent)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {c.balance_due > 0 ? (
                        <div className="space-y-1">
                          <span className={`${BADGE_DANGER_CLS} whitespace-nowrap`}>دين: {currency(c.balance_due)}</span>
                          {overLimit && <p className="text-xs font-semibold text-destructive">تجاوز السقف</p>}
                        </div>
                      ) : c.advance_balance > 0 ? (
                        <span className={`${BADGE_PRIMARY_CLS} whitespace-nowrap`}>تسبيق: {currency(c.advance_balance)}</span>
                      ) : (
                        <span className={`${BADGE_SUCCESS_CLS} whitespace-nowrap`}>مصفّى</span>
                      )}
                    </td>
                    <td className="num-tabular whitespace-nowrap px-3 py-3 text-xs font-semibold text-primary">
                      {number(c.loyalty_points)}
                    </td>
                    <td className="px-3.5 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/customers/${c.id}`)}
                          title="فتح البروفايل والدفتر"
                          className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-muted-foreground hover:bg-muted hover:text-primary"
                        >
                          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/customers/${c.id}?tab=profile`)}
                          title="تعديل البروفايل"
                          className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          title="حذف"
                          className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-destructive hover:opacity-90"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="num-tabular">
            صفحة {page} من {pages} ({number(total)} زبون)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} /> السابق
            </button>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
            >
              التالي <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}

      {createModal && (
        <CustomerModal
          customer={null}
          onClose={() => setCreateModal(false)}
          onSaved={(saved) => {
            setCreateModal(false);
            if (saved?.id) navigate(`/customers/${saved.id}`);
            else load();
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        danger
        busy={deleting}
        title="حذف ملف الزبون"
        message={
          deleteTarget
            ? `هل تريد حذف "${deleteTarget.name}"؟ يشترط تصفية الرصيد (0 دج) وستبقى الفواتير السابقة محفوظة بالاسم.`
            : ''
        }
        confirmLabel="حذف الزبون"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
