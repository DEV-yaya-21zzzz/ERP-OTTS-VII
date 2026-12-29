import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FolderOpen,
  Loader2,
  Printer,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { api } from '../../lib/api';
import { number } from '../../lib/format';
import { useSettings } from '../../context/SettingsContext';
import {
  middleEllipsis,
  pickInvoicesDirectory,
  resolveDefaultInvoicesPath,
} from '../../lib/invoicesFolder';
import {
  ALERT_ERROR_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_PRIMARY_CLS,
  BADGE_SUCCESS_CLS,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../../lib/ui';
import GlowButton from '../GlowButton';
import ManualPathDialog from '../ManualPathDialog';

const JOB_STATUS_META = {
  completed: { label: 'مكتملة', cls: BADGE_SUCCESS_CLS },
  failed: { label: 'فشلت', cls: BADGE_DANGER_CLS },
  printing: { label: 'جاري الطباعة', cls: BADGE_PRIMARY_CLS },
  pending: { label: 'قيد الانتظار', cls: BADGE_NEUTRAL_CLS },
};

function Toggle({ label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3.5">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full border border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          checked ? 'bg-primary' : 'bg-muted'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4.5 w-4.5 rounded-full shadow transition-all ${
            checked ? 'start-[22px] bg-primary-foreground' : 'start-0.5 bg-card'
          }`}
        />
      </button>
    </div>
  );
}

export default function PrinterTab({ t, showToast }) {
  const { settings, persist } = useSettings();
  const [defaultFolder, setDefaultFolder] = useState('');
  const [pendingOutsideFolder, setPendingOutsideFolder] = useState('');
  const [manualPathOpen, setManualPathOpen] = useState(false);
  const [config, setConfig] = useState({
    engine: 'pdf',
    printer_name: '',
    network_host: '',
    network_port: 9100,
    paper_size: 'thermal_80',
    copies: 1,
    open_drawer: false,
    cut_paper: true,
  });
  const [printers, setPrinters] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [jobFilter, setJobFilter] = useState('all');
  const [loadingPrinters, setLoadingPrinters] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    resolveDefaultInvoicesPath().then((p) => {
      if (active) setDefaultFolder(p);
    });
    return () => {
      active = false;
    };
  }, []);

  const chooseInvoicesFolder = async () => {
    const res = await pickInvoicesDirectory(settings.invoicesFolder || defaultFolder);
    if (res?.unsupportedNativePicker) {
      setManualPathOpen(true);
      return;
    }
    if (!res || res.canceled || !res.path) return;
    if (res.outsideProfile) {
      setPendingOutsideFolder(res.path);
      return;
    }
    await persist({ invoicesFolder: res.path, invoicesFolderConfigured: true });
    showToast?.(t('settings.printer.saved'));
  };

  const refreshAll = async () => {
    setLoadingPrinters(true);
    setError('');
    try {
      const [cfg, prnRes, jobList] = await Promise.all([
        api.print.getSettings(),
        api.print.printers(),
        api.print.jobs(100),
      ]);
      setConfig(cfg);
      setPrinters(prnRes.printers || []);
      setJobs(jobList || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingPrinters(false);
    }
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const refreshJobs = async () => {
    try {
      setJobs(await api.print.jobs(100));
    } catch {
      /* ignore */
    }
  };

  const saveConfig = async () => {
    setSaving(true);
    setError('');
    try {
      const saved = await api.print.saveSettings(config);
      setConfig(saved);
      showToast(t('settings.printer.saved'));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const runTest = async () => {
    setTesting(true);
    setError('');
    try {
      await api.print.saveSettings(config);
      await api.print.testPrint({
        engine: config.engine,
        paperSize: config.paper_size,
        printerName: config.printer_name,
        networkHost: config.network_host,
        networkPort: config.network_port,
        openDrawer: config.open_drawer,
      });
      await refreshJobs();
      showToast(t('settings.printer.testSuccess'));
    } catch (err) {
      setError(err.message);
      await refreshJobs();
    } finally {
      setTesting(false);
    }
  };

  const retry = async (id) => {
    setError('');
    try {
      await api.print.retryJob(id);
      await refreshJobs();
    } catch (err) {
      setError(err.message);
      await refreshJobs();
    }
  };

  const clearDone = async () => {
    await api.print.clearJobs();
    await refreshJobs();
  };

  const downloadJobPdf = async (job) => {
    setError('');
    try {
      await api.print.downloadPdf(api.print.jobFileUrl(job.id), `print-job-${job.id}.pdf`);
    } catch (err) {
      setError(err.message);
    }
  };

  const jobStats = useMemo(() => {
    const completed = jobs.filter((j) => j.status === 'completed').length;
    const failed = jobs.filter((j) => j.status === 'failed').length;
    return { total: jobs.length, completed, failed };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    if (jobFilter === 'all') return jobs;
    return jobs.filter((j) => j.status === jobFilter);
  }, [jobs, jobFilter]);

  const isEscPos = config.engine === 'escpos_win' || config.engine === 'escpos_net';

  return (
    <div className="space-y-4">
      {error && (
        <div className={ALERT_ERROR_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} /> {error}
        </div>
      )}

      <div className={`${CARD_CLS} space-y-5 p-4`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLS}>{t('settings.printer.engineLabel')}</label>
            <select
              value={config.engine}
              onChange={(e) => setConfig({ ...config, engine: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="pdf">{t('settings.printer.engines.pdf')}</option>
              <option value="windows_gdi">{t('settings.printer.engines.windows_gdi')}</option>
              <option value="escpos_win">{t('settings.printer.engines.escpos_win')}</option>
              <option value="escpos_net">{t('settings.printer.engines.escpos_net')}</option>
            </select>
          </div>

          <div>
            <label className={LABEL_CLS}>{t('settings.printer.paperSize')}</label>
            <select
              value={config.paper_size}
              onChange={(e) => setConfig({ ...config, paper_size: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="thermal_80">{t('settings.printer.papers.thermal_80')}</option>
              <option value="thermal_58">{t('settings.printer.papers.thermal_58')}</option>
              <option value="a4">{t('settings.printer.papers.a4')}</option>
              <option value="a5">{t('settings.printer.papers.a5')}</option>
              <option value="a6">{t('settings.printer.papers.a6')}</option>
              <option value="letter">{t('settings.printer.papers.letter')}</option>
            </select>
          </div>
        </div>

        {(config.engine === 'windows_gdi' || config.engine === 'escpos_win') && (
          <div>
            <label className={LABEL_CLS}>{t('settings.printer.windowsPrinter')}</label>
            <div className="flex gap-2">
              <select
                value={config.printer_name}
                onChange={(e) => setConfig({ ...config, printer_name: e.target.value })}
                className={`${INPUT_CLS} flex-1`}
              >
                <option value="">{t('settings.printer.defaultPrinter')}</option>
                {printers.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                    {p.isDefault ? ' (الافتراضية)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={refreshAll}
                disabled={loadingPrinters}
                title={t('settings.printer.refreshPrinters')}
                className={SECONDARY_BTN_CLS}
              >
                <RefreshCw className={`h-4 w-4 ${loadingPrinters ? 'animate-spin' : ''}`} strokeWidth={1.75} />
              </button>
            </div>
          </div>
        )}

        {config.engine === 'escpos_net' && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>{t('settings.printer.networkHost')}</label>
              <input
                value={config.network_host}
                onChange={(e) => setConfig({ ...config, network_host: e.target.value })}
                placeholder="192.168.1.200"
                className={`${INPUT_CLS} num-tabular`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{t('settings.printer.networkPort')}</label>
              <input
                type="number"
                min="1"
                max="65535"
                value={config.network_port}
                onChange={(e) => setConfig({ ...config, network_port: Number(e.target.value) || 9100 })}
                className={`${INPUT_CLS} num-tabular`}
              />
            </div>
          </div>
        )}

        <div className="sm:max-w-xs">
          <label className={LABEL_CLS}>{t('settings.printer.copies')}</label>
          <input
            type="number"
            min="1"
            max="10"
            value={config.copies}
            onChange={(e) => setConfig({ ...config, copies: Number(e.target.value) || 1 })}
            className={`${INPUT_CLS} num-tabular`}
          />
        </div>

        <div className="space-y-2 rounded-[var(--radius-control)] border border-border bg-transparent p-4">
          <label className={LABEL_CLS}>{t('settings.printer.invoicesFolder')}</label>
          <p className="text-xs text-muted-foreground">{t('settings.printer.invoicesFolderDesc')}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div
              title={settings.invoicesFolder || defaultFolder}
              dir="ltr"
              className="flex h-11 min-w-0 flex-1 items-center rounded-[10px] border border-input bg-card px-3.5 font-mono text-xs text-foreground"
            >
              <span className="truncate">
                {middleEllipsis(settings.invoicesFolder || defaultFolder || 'Documents\\ERP-OTTS\\Invoices', 48)}
              </span>
            </div>
            <button
              type="button"
              onClick={chooseInvoicesFolder}
              className={SECONDARY_BTN_CLS}
            >
              <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
              {t('settings.printer.changeFolder')}
            </button>
            <button
              type="button"
              onClick={async () => {
                await persist({ invoicesFolder: defaultFolder || '', invoicesFolderConfigured: true });
                setPendingOutsideFolder('');
                showToast?.(t('settings.printer.saved'));
              }}
              className={SECONDARY_BTN_CLS}
            >
              {t('settings.printer.useDefaultFolder')}
            </button>
          </div>
          {pendingOutsideFolder && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3 py-2 text-xs text-warning">
              <span>{t('settings.printer.outsideProfileConfirm')}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingOutsideFolder('')}
                  className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
                >
                  {t('settings.printer.cancelAction')}
                </button>
                <GlowButton
                  onClick={async () => {
                    const target = pendingOutsideFolder;
                    setPendingOutsideFolder('');
                    await persist({ invoicesFolder: target, invoicesFolderConfigured: true });
                    showToast?.(t('settings.printer.saved'));
                  }}
                  className="min-h-8 px-3 py-1 text-xs"
                >
                  {t('settings.printer.confirmContinue')}
                </GlowButton>
              </div>
            </div>
          )}
        </div>

        {isEscPos && (
          <div className="space-y-3">
            <Toggle
              label={t('settings.printer.cutPaper')}
              description={t('settings.printer.cutPaperDesc')}
              checked={!!config.cut_paper}
              onChange={(v) => setConfig({ ...config, cut_paper: v })}
            />
            <Toggle
              label={t('settings.printer.openDrawer')}
              description={t('settings.printer.openDrawerDesc')}
              checked={!!config.open_drawer}
              onChange={(v) => setConfig({ ...config, open_drawer: v })}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
          <GlowButton onClick={saveConfig} disabled={saving}>
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            ) : (
              <Save className="h-4 w-4" strokeWidth={1.75} />
            )}
            {t('settings.printer.saveConfig')}
          </GlowButton>
          <button type="button" onClick={runTest} disabled={testing} className={SECONDARY_BTN_CLS}>
            {testing ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            ) : (
              <Printer className="h-4 w-4" strokeWidth={1.75} />
            )}
            {t('settings.printer.testPrint')}
          </button>
        </div>
      </div>

      {/* Queue Metrics + Filter */}
      <div className="grid grid-cols-3 gap-3">
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs font-medium text-muted-foreground">إجمالي المهام</p>
          <p className="num-tabular mt-1 text-xl font-bold text-foreground">{number(jobStats.total)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs font-medium text-muted-foreground">المهام المكتملة</p>
          <p className="num-tabular mt-1 text-xl font-bold text-success">{number(jobStats.completed)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs font-medium text-muted-foreground">المهام الفاشلة</p>
          <p className="num-tabular mt-1 text-xl font-bold text-destructive">{number(jobStats.failed)}</p>
        </div>
      </div>

      <div className={`overflow-hidden ${CARD_CLS}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-semibold text-foreground">{t('settings.printer.queueTitle')}</h3>
            <div className={SEGMENT_WRAP_CLS}>
              {[
                { id: 'all', label: 'الكل' },
                { id: 'completed', label: 'مكتملة' },
                { id: 'failed', label: 'فشلت' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setJobFilter(f.id)}
                  className={`min-h-8 px-2.5 py-1 text-xs ${segmentBtnCls(jobFilter === f.id)}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshJobs}
              aria-label="تحديث طابور الطباعة"
              className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={clearDone}
              className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} /> {t('settings.printer.clearCompleted')}
            </button>
          </div>
        </div>

        {filteredJobs.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            {t('settings.printer.emptyQueue')}
          </p>
        ) : (
          <div className="divide-y divide-border">
            {filteredJobs.map((job) => {
              const statusMeta = JOB_STATUS_META[job.status] || JOB_STATUS_META.pending;
              return (
                <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{job.title}</p>
                    <p className="num-tabular text-xs text-muted-foreground">
                      {job.engine} · {job.printer_target} · {job.paper_size} · {job.created_at}
                    </p>
                    {job.error && <p className="mt-1 text-xs text-destructive">{job.error}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={statusMeta.cls}>{statusMeta.label}</span>
                    {job.output_path && (
                      <button
                        type="button"
                        onClick={() => downloadJobPdf(job)}
                        className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                      >
                        <Download className="h-4 w-4" strokeWidth={1.75} /> {t('settings.printer.downloadPdf')}
                      </button>
                    )}
                    {job.status === 'failed' && (
                      <button
                        type="button"
                        onClick={() => retry(job.id)}
                        className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                      >
                        {t('settings.printer.retry')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <ManualPathDialog
        open={manualPathOpen}
        title={t('settings.printer.invoicesFolder')}
        initialValue={settings.invoicesFolder || defaultFolder}
        onCancel={() => setManualPathOpen(false)}
        onConfirm={async (next) => {
          setManualPathOpen(false);
          await persist({ invoicesFolder: next, invoicesFolderConfigured: true });
          showToast?.(t('settings.printer.saved'));
        }}
      />
    </div>
  );
}
