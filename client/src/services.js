/** What someone choosing a service wants to know first: which approvals it goes through. */
export const describeService = (wf) => {
  if (wf.description) return wf.description;
  let flow = wf.flow_structure || {};
  if (typeof flow === 'string') { try { flow = JSON.parse(flow); } catch { flow = {}; } }
  const steps = (flow.nodes || []).filter((n) => n.type === 'task').map((n) => n.data?.label).filter(Boolean);
  if (steps.length === 0) return 'Submit a document and follow it through each approval.';
  return `${steps.length} ${steps.length === 1 ? 'approval' : 'approvals'}: ${steps.join(', ')}.`;
};
