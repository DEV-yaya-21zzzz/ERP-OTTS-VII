'use strict';

const { randomUUID } = require('crypto');
const db = require('../db');
const { sanitizeAppSettings } = require('../utils/fiscal');
const {
  BUILTIN_MAP,
  BUILTIN_TEMPLATE_PRESETS,
  DEFAULT_INVOICE_TEMPLATES,
  TEMPLATE_CATEGORIES,
  TEMPLATE_DOC_TYPES,
  listCustomTemplates,
  parseCustomRow,
  readDefaultTemplateMap,
  sanitizeTemplateConfig,
} = require('../utils/invoiceTemplates');

function templateExists(id) {
  if (!id || typeof id !== 'string') return false;
  if (BUILTIN_MAP.has(id)) return true;
  const row = db.prepare('SELECT id FROM invoice_design_templates WHERE id = ?').get(id);
  return Boolean(row);
}

function saveDefaultsMap(nextDefaults) {
  const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
  let current = {};
  try {
    current = row ? JSON.parse(row.config_json || '{}') : {};
  } catch {
    current = {};
  }
  const merged = sanitizeAppSettings({ ...current, defaultInvoiceTemplates: nextDefaults }, current);
  db.prepare(
    `INSERT INTO app_settings (id, config_json, updated_at)
     VALUES ('default', ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`
  ).run(JSON.stringify(merged));
  return merged.defaultInvoiceTemplates;
}

exports.list = (req, res) => {
  try {
    const category = String(req.query.category || '').trim();
    const presets = category && TEMPLATE_CATEGORIES.includes(category)
      ? BUILTIN_TEMPLATE_PRESETS.filter((p) => p.category === category)
      : BUILTIN_TEMPLATE_PRESETS;
    const allCustom = listCustomTemplates(db);
    const custom = category && TEMPLATE_CATEGORIES.includes(category)
      ? allCustom.filter((p) => p.category === category)
      : allCustom;

    res.json({
      presets,
      custom,
      defaults: readDefaultTemplateMap(db),
      docTypes: TEMPLATE_DOC_TYPES,
      categories: TEMPLATE_CATEGORIES,
    });
  } catch (err) {
    console.error('List invoice templates error:', err);
    res.status(500).json({ error: 'تعذر تحميل قوالب الفواتير' });
  }
};

exports.create = (req, res) => {
  try {
    const { base_preset_id, name, category, config } = req.body || {};
    const basePreset = BUILTIN_MAP.get(String(base_preset_id || '').trim());
    if (!basePreset) {
      return res.status(400).json({ error: 'القالب الأساسي المحدد غير موجود' });
    }
    const cleanName = String(name || '').trim().slice(0, 80);
    if (!cleanName) {
      return res.status(400).json({ error: 'اسم القالب المخصص مطلوب' });
    }
    const cleanCategory = TEMPLATE_CATEGORIES.includes(category) ? category : basePreset.category;
    const cleanConfig = sanitizeTemplateConfig(config, basePreset.config);

    const id = `custom-${randomUUID()}`;
    db.prepare(
      `INSERT INTO invoice_design_templates (id, base_preset_id, name, category, config_json, is_builtin, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, datetime('now', 'localtime'), datetime('now', 'localtime'))`
    ).run(id, basePreset.id, cleanName, cleanCategory, JSON.stringify(cleanConfig));

    const created = db.prepare('SELECT * FROM invoice_design_templates WHERE id = ?').get(id);
    res.status(201).json(parseCustomRow(created));
  } catch (err) {
    console.error('Create invoice template error:', err);
    res.status(400).json({ error: err.message || 'تعذر حفظ القالب المخصص' });
  }
};

exports.update = (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (BUILTIN_MAP.has(id)) {
      return res.status(403).json({ error: 'لا يمكن تعديل القوالب الجاهزة المدمجة؛ قم بنسخ القالب لتخصيصه.' });
    }
    const existing = db.prepare('SELECT * FROM invoice_design_templates WHERE id = ? AND is_builtin = 0').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'القالب المخصص غير موجود' });
    }
    const currentParsed = parseCustomRow(existing);
    const { name, category, config } = req.body || {};
    const nextName = name !== undefined ? String(name).trim().slice(0, 80) : currentParsed.name;
    if (!nextName) {
      return res.status(400).json({ error: 'اسم القالب مطلوب' });
    }
    const nextCategory = TEMPLATE_CATEGORIES.includes(category) ? category : currentParsed.category;
    const nextConfig = sanitizeTemplateConfig(config || currentParsed.config, currentParsed.config);

    db.prepare(
      `UPDATE invoice_design_templates
       SET name = ?, category = ?, config_json = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(nextName, nextCategory, JSON.stringify(nextConfig), id);

    const updated = db.prepare('SELECT * FROM invoice_design_templates WHERE id = ?').get(id);
    res.json(parseCustomRow(updated));
  } catch (err) {
    console.error('Update invoice template error:', err);
    res.status(400).json({ error: err.message || 'تعذر تحديث القالب' });
  }
};

exports.remove = (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (BUILTIN_MAP.has(id)) {
      return res.status(403).json({ error: 'لا يمكن حذف القوالب الجاهزة المدمجة.' });
    }
    const existing = db.prepare('SELECT * FROM invoice_design_templates WHERE id = ? AND is_builtin = 0').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'القالب المخصص غير موجود' });
    }

    const baseId = BUILTIN_MAP.has(existing.base_preset_id)
      ? existing.base_preset_id
      : null;

    db.transaction(() => {
      db.prepare('DELETE FROM invoice_design_templates WHERE id = ?').run(id);
      const defaults = readDefaultTemplateMap(db);
      let changed = false;
      for (const key of TEMPLATE_DOC_TYPES) {
        if (defaults[key] === id) {
          defaults[key] = baseId || DEFAULT_INVOICE_TEMPLATES[key];
          changed = true;
        }
      }
      if (changed) saveDefaultsMap(defaults);
      db.prepare('UPDATE custom_documents SET template_id = ? WHERE template_id = ?').run(baseId || '', id);
    })();

    res.json({ success: true, defaults: readDefaultTemplateMap(db) });
  } catch (err) {
    console.error('Delete invoice template error:', err);
    res.status(500).json({ error: 'تعذر حذف القالب المخصص' });
  }
};

exports.updateDefaults = (req, res) => {
  try {
    const body = req.body || {};
    const current = readDefaultTemplateMap(db);
    const next = { ...current };
    let applied = 0;

    for (const key of TEMPLATE_DOC_TYPES) {
      if (body[key] === undefined) continue;
      const tplId = String(body[key] || '').trim();
      if (!templateExists(tplId)) {
        return res.status(400).json({ error: `القالب المحدد غير موجود للنوع "${key}"` });
      }
      next[key] = tplId;
      applied += 1;
    }

    if (applied === 0) {
      return res.status(400).json({ error: 'لم يتم إرسال أي نوع وثيقة لتحديث قالبه الافتراضي' });
    }

    const saved = saveDefaultsMap(next);
    res.json({ defaults: saved });
  } catch (err) {
    console.error('Update default invoice templates error:', err);
    res.status(400).json({ error: err.message || 'تعذر حفظ القوالب الافتراضية' });
  }
};
