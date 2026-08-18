// src/api/checklists.js
import { supabase } from '../utils/supabaseClient';

// submit (Draft -> Submitted)
export async function submitChecklist(id) {
  const { data, error } = await supabase.rpc('submit_checklist', { p_id: id });
  if (error) throw error;
  return data;
}

// approve flow (Submitted -> Reviewed -> Approved/Rejected)
export async function approveChecklist(id, nextStatus, reason = null) {
  const { data, error } = await supabase.rpc('approve_checklist', {
    p_id: id,
    p_status: nextStatus,     // 'Reviewed' | 'Approved' | 'Rejected'
    p_reason: reason,         // string or null
  });
  if (error) throw error;
  return data;
}
