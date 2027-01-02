import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  Loader2,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import {
  ALERT_ERROR_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_PRIMARY_CLS,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  SECONDARY_BTN_CLS,
} from '../../lib/ui';
import GlowButton from '../GlowButton';
import ConfirmDialog from '../ConfirmDialog';

const EMPTY_FORM = {
  username: '',
  full_name: '',
  password: '',
  pin_code: '',
  role: 'cashier',
};

export default function UsersTab({ showToast }) {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editingId, setEditingId] = useState('');
  const [editPatch, setEditPatch] = useState({ full_name: '', role: 'cashier', password: '', pin_code: '' });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.auth.listUsers();
      setUsers(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || 'تعذر تحميل قائمة المستخدمين');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.auth.createUser({
        username: form.username.trim(),
        full_name: form.full_name.trim(),
        password: form.password,
        pin_code: form.pin_code.trim(),
        role: form.role,
      });
      setForm(EMPTY_FORM);
      showToast?.('تم إنشاء الحساب بنجاح');
      await loadUsers();
    } catch (err) {
      setError(err.message || 'تعذر إنشاء الحساب');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (u) => {
    setEditingId(u.id);
    setEditPatch({
      full_name: u.full_name || '',
      role: u.role,
      password: '',
      pin_code: '',
    });
    setError('');
  };

  const saveEdit = async (id) => {
    setSaving(true);
    setError('');
    try {
      await api.auth.updateUser(id, {
        full_name: editPatch.full_name.trim(),
        role: editPatch.role,
        ...(editPatch.password ? { password: editPatch.password } : {}),
        ...(editPatch.pin_code.trim() ? { pin_code: editPatch.pin_code.trim() } : {}),
      });
      setEditingId('');
      showToast?.('تم تحديث بيانات الحساب');
      await loadUsers();
    } catch (err) {
      setError(err.message || 'تعذر تحديث الحساب');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setError('');
    try {
      await api.auth.deleteUser(deleteTarget.id);
      setDeleteTarget(null);
      showToast?.('تم حذف الحساب');
      await loadUsers();
    } catch (err) {
      setError(err.message || 'تعذر حذف الحساب');
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className={ALERT_ERROR_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleCreate} className={`${CARD_CLS} space-y-4 p-4`}>
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <UserPlus className="h-4 w-4 text-primary" strokeWidth={1.75} />
          <h3 className="text-sm font-semibold text-foreground">إضافة مستخدم جديد</h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className={LABEL_CLS}>اسم المستخدم</label>
            <input
              dir="ltr"
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              placeholder="cashier1"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>الاسم الكامل</label>
            <input
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder="بائع الصندوق"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>الدور</label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="cashier">كاشير (Cashier)</option>
              <option value="admin">مدير (Admin)</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>كلمة المرور</label>
            <input
              type="password"
              required
              minLength={4}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>رمز PIN (اختياري)</label>
            <input
              dir="ltr"
              inputMode="numeric"
              value={form.pin_code}
              onChange={(e) => setForm({ ...form, pin_code: e.target.value.replace(/\D/g, '').slice(0, 8) })}
              placeholder="1234"
              className={`${INPUT_CLS} num-tabular`}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-muted-foreground">
            حساب <strong className="text-foreground">الكاشير</strong> يبيع فقط ولا يستطيع تغيير الأسعار أو المنتجات أو المخزون أو الإعدادات.
            المرتجعات وتجاوز حد التخفيض تتطلب رمز PIN المدير.
          </p>
          <GlowButton type="submit" disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : <UserPlus className="h-4 w-4" strokeWidth={1.75} />}
            إضافة الحساب
          </GlowButton>
        </div>
      </form>

      <div className={`overflow-hidden ${CARD_CLS}`}>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <h3 className="text-sm font-semibold text-foreground">الحسابات المسجلة ({users.length})</h3>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> جاري التحميل...
          </div>
        ) : (
          <div className="divide-y divide-border">
            {users.map((u) => {
              const isSelf = currentUser?.id === u.id;
              const isEditing = editingId === u.id;
              return (
                <div key={u.id} className="space-y-3 px-4 py-3.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-foreground">{u.full_name || u.username}</p>
                        <span className="font-mono text-xs text-muted-foreground" dir="ltr">@{u.username}</span>
                        <span className={u.role === 'admin' ? BADGE_PRIMARY_CLS : BADGE_NEUTRAL_CLS}>
                          <Shield className="h-3 w-3" strokeWidth={1.75} />
                          {u.role === 'admin' ? 'مدير' : 'كاشير'}
                        </span>
                        {u.has_pin && (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <KeyRound className="h-3 w-3" strokeWidth={1.75} /> PIN مفعّل
                          </span>
                        )}
                        {isSelf && <span className="text-xs font-medium text-primary">(حسابك الحالي)</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingId('') : startEdit(u))}
                        className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
                      >
                        {isEditing ? 'إلغاء' : 'تعديل'}
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          disabled={saving}
                          className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-control)] border border-border px-2.5 py-1 text-xs text-destructive hover:bg-destructive/10"
                          aria-label={`حذف ${u.username}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          حذف
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="grid gap-3 rounded-[var(--radius-control)] border border-border bg-muted/30 p-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label className={LABEL_CLS}>الاسم الكامل</label>
                        <input
                          value={editPatch.full_name}
                          onChange={(e) => setEditPatch({ ...editPatch, full_name: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLS}>الدور</label>
                        <select
                          value={editPatch.role}
                          onChange={(e) => setEditPatch({ ...editPatch, role: e.target.value })}
                          className={INPUT_CLS}
                        >
                          <option value="cashier">كاشير (Cashier)</option>
                          <option value="admin">مدير (Admin)</option>
                        </select>
                      </div>
                      <div>
                        <label className={LABEL_CLS}>كلمة مرور جديدة</label>
                        <input
                          type="password"
                          value={editPatch.password}
                          onChange={(e) => setEditPatch({ ...editPatch, password: e.target.value })}
                          placeholder="اتركه فارغاً للإبقاء"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLS}>PIN جديد (4–8 أرقام)</label>
                        <div className="flex gap-2">
                          <input
                            dir="ltr"
                            inputMode="numeric"
                            value={editPatch.pin_code}
                            onChange={(e) => setEditPatch({ ...editPatch, pin_code: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                            placeholder="اختياري"
                            className={`${INPUT_CLS} num-tabular flex-1`}
                          />
                          <GlowButton type="button" onClick={() => saveEdit(u.id)} disabled={saving} className="min-h-10 px-3 text-xs">
                            حفظ
                          </GlowButton>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="حذف حساب مستخدم"
        message={deleteTarget ? `هل أنت متأكد من حذف الحساب "${deleteTarget.username}" نهائياً؟` : ''}
        confirmLabel="حذف الحساب"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
