const db = require('../config/db');

function toIsoString(value) {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? new Date(value).toISOString() : null;
}

function toStoreSettingDto(row) {
  if (!row) {
    return null;
  }
  return {
    id: Number(row.id),
    settingKey: row.setting_key,
    outletName: row.outlet_name,
    outletTagline: row.outlet_tagline,
    branchLabel: row.branch_label,
    outletAddress: row.outlet_address,
    outletPhone: row.outlet_phone,
    outletNib: row.outlet_nib || '',
    defaultNoteFooter: row.default_note_footer || '',
    updatedAt: toIsoString(row.updated_at),
  };
}

async function getPrimaryOutletSetting(conn = db) {
  const sql = `
    SELECT id, setting_key, outlet_name, outlet_tagline, branch_label,
           outlet_address, outlet_phone, outlet_nib, default_note_footer, updated_at
    FROM store_settings
    WHERE setting_key = 'primary_outlet'
    LIMIT 1
  `;
  const [rows] = await conn.execute(sql);
  return rows.length > 0 ? toStoreSettingDto(rows[0]) : null;
}

async function updatePrimaryOutletSetting({
  outletName,
  outletTagline,
  branchLabel,
  outletAddress,
  outletPhone,
  outletNib,
  defaultNoteFooter,
}) {
  const sql = `
    UPDATE store_settings
    SET outlet_name = ?,
        outlet_tagline = ?,
        branch_label = ?,
        outlet_address = ?,
        outlet_phone = ?,
        outlet_nib = ?,
        default_note_footer = ?
    WHERE setting_key = 'primary_outlet'
  `;
  await db.execute(sql, [
    outletName,
    outletTagline,
    branchLabel,
    outletAddress,
    outletPhone,
    outletNib || null,
    defaultNoteFooter || null,
  ]);
  return getPrimaryOutletSetting();
}

module.exports = {
  getPrimaryOutletSetting,
  updatePrimaryOutletSetting,
};
