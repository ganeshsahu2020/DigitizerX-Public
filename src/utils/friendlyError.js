// utils/friendlyError.js
export const friendlySupabaseError = (err) => {
  const m = (err?.message || '').toLowerCase();
  if (m.includes('row-level security')) return "You don't have permission to modify labels.";
  if (m.includes('label_master_label_id_key')) return "Label ID already exists.";
  return err?.message || 'Request failed';
};
