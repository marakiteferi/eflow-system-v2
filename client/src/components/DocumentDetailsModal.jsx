import React, { useState, useEffect, useRef, useContext } from 'react';
import api, { fileUrl as buildFileUrl } from '../api';
import { AuthContext } from '../context/AuthContext';
import Icon from './Icon';
import { Badge, Button, IconButton, FilePicker, Loading, Modal, Notice, StatusBadge, TextButton, Toast } from './ui';
import { formatDate, formatDateTime } from '../format';

// ── Progress tracker ─────────────────────────────────────────────────────────
// Predicts the steps a document will pass through, mirroring the server's routing
// rules (server/src/services/workflowGraph.js). Untagged documents are shown on the
// TRUE path of a condition until a reviewer tags them.
const PASS_THROUGH = ['join', 'email', 'spawn', 'delay'];

const conditionMatches = (node, tag) => {
  const values = String(node.data?.conditionValue || '').split(',').map(v => v.toLowerCase().trim()).filter(Boolean);
  return values.includes(String(tag || '').toLowerCase().trim());
};

const buildProgressSteps = (flowStructure, docTag) => {
  let flow = flowStructure;
  if (!flow) return [];
  if (typeof flow === 'string') {
    try { flow = JSON.parse(flow); } catch (e) { return []; }
  }
  const nodes = flow.nodes || [];
  const edges = flow.edges || [];
  const byId = new Map(nodes.map(n => [n.id, n]));
  const outgoing = new Map();
  edges.forEach(e => { if (!outgoing.has(e.source)) outgoing.set(e.source, []); outgoing.get(e.source).push(e); });
  const next = (id) => (outgoing.get(id) || [])[0]?.target || null;

  // Skip steps nobody acts on (emails, timers, merge gates outside a branch)
  const skip = (id, visited) => {
    let cur = id;
    while (cur && byId.has(cur) && PASS_THROUGH.includes(byId.get(cur).type) && !visited.has(cur)) {
      visited.add(cur);
      cur = next(cur);
    }
    return cur;
  };

  // Inside a parallel branch: find its first approval step, and the merge gate it leads to
  const walkBranch = (startId) => {
    let cur = startId;
    let firstTask = null;
    const seen = new Set();
    while (cur && byId.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      const n = byId.get(cur);
      if (n.type === 'join') return { firstTask, joinId: cur };
      if (n.type === 'task' && !firstTask) firstTask = n;
      cur = next(cur);
    }
    return { firstTask, joinId: null };
  };

  const startNode = nodes.find(n => !edges.some(e => e.target === n.id)) || nodes[0];
  if (!startNode) return [];

  const path = [];
  const visited = new Set();
  let currentId = skip(startNode.id, visited);

  while (currentId && byId.has(currentId) && !visited.has(currentId)) {
    visited.add(currentId);
    const node = byId.get(currentId);

    if (node.type === 'parallel') {
      const branches = (outgoing.get(node.id) || []).map(e => walkBranch(e.target));
      const tasks = branches.map(b => b.firstTask).filter(Boolean);
      if (tasks.length > 0) {
        path.push({
          type: 'parallel_group',
          id: node.id,
          nodes: tasks,
          label: 'Parallel Review',
          subLabels: tasks.map(t => t.data?.label || 'Approval'),
          totalNeeded: tasks.length,
        });
        tasks.forEach(t => visited.add(t.id));
      }
      const joinId = branches.find(b => b.joinId)?.joinId;
      currentId = joinId ? skip(next(joinId), visited) : null;
      continue;
    }

    if (node.type === 'condition') {
      path.push({ type: 'condition_note', id: node.id, label: `Decision: ${node.data?.label || 'Condition Check'}` });
      const handle = !docTag || conditionMatches(node, docTag) ? 'true' : 'false';
      const edge = (outgoing.get(node.id) || []).find(e => e.sourceHandle === handle);
      currentId = edge ? skip(edge.target, visited) : null;
      continue;
    }

    if (node.type === 'task') {
      path.push({ type: 'task', id: node.id, label: node.data?.label || 'Approval Task' });
    }
    currentId = skip(next(currentId), visited);
  }

  return path;
};

const Section = ({ title, action, children }) => (
  <section className="py-6 border-t border-line first:border-t-0 first:pt-0">
    <div className="flex items-center justify-between gap-3 mb-4">
      <h3 className="text-[15px] font-semibold text-gray-900">{title}</h3>
      {action}
    </div>
    {children}
  </section>
);

// How each stage of the route is drawn
const STEP_LOOK = {
  completed: { circle: 'bg-green-100 text-green-700', icon: 'check', text: 'text-gray-900', note: '' },
  current: { circle: 'border-2 border-brand-500 bg-surface', text: 'text-gray-900 font-medium', note: 'Waiting for approval' },
  rejected: { circle: 'bg-red-100 text-red-700', icon: 'close', text: 'text-gray-900 font-medium', note: 'Rejected here' },
  future: { circle: 'border-2 border-gray-300 bg-surface', text: 'text-gray-500', note: '' },
};

const DocumentDetailsModal = ({ document, onClose }) => {
  const { user } = useContext(AuthContext);
  const [history, setHistory] = useState([]);
  const [clearances, setClearances] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [versions, setVersions] = useState([]);
  const [workflow, setWorkflow] = useState(null);
  const [attachFile, setAttachFile] = useState(null);
  const [attachDesc, setAttachDesc] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [scale, setScale] = useState(1);
  const [chainVerification, setChainVerification] = useState(null);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isAttaching, setIsAttaching] = useState(false);
  const [toastMsg, setToastMsg] = useState({ type: '', text: '' });
  
  const [verificationLinks, setVerificationLinks] = useState([]);
  const [showVerificationLinksSection, setShowVerificationLinksSection] = useState(false);
  const [newLinkPurpose, setNewLinkPurpose] = useState('');
  const [newLinkExpiryDays, setNewLinkExpiryDays] = useState('');
  const [newLinkMaxUses, setNewLinkMaxUses] = useState('');
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  
  const [tagHistory, setTagHistory] = useState([]);

  const showToast = (type, text) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg({ type: '', text: '' }), 4000);
  };
  
  const viewerRef = useRef(null);
  const imageContainerRef = useRef(null);

  // 1. Safely calculate file data BEFORE the hooks using optional chaining (?)
  const cleanPath = document?.file_path?.replace(/\\/g, '/') || '';
  const finalPath = cleanPath.startsWith('/') ? cleanPath.substring(1) : cleanPath;
  const fileUrl = finalPath ? `${buildFileUrl(finalPath)}&v=${Date.now()}` : '';
  const isPdf = finalPath.toLowerCase().endsWith('.pdf');
  const isImage = finalPath.match(/\.(jpg|jpeg|png)$/i);

  // HOOK 1: Fetch History
  useEffect(() => {
    const fetchHistory = async () => {
      if (!document) return; // Safe guard inside the hook
      try {
        const [histRes, clearRes, attachRes, versionsRes, vLinksRes, tagHistRes, wfRes] = await Promise.all([
          api.get(`/documents/${document.id}/history`),
          api.get(`/documents/${document.id}/clearances`).catch(() => ({ data: [] })),
          api.get(`/documents/${document.id}/attachments`).catch(() => ({ data: [] })),
          api.get(`/documents/${document.id}/versions`).catch(() => ({ data: [] })),
          // Only the submitter manages share links for their document
          document.submitter_id === user?.id ? api.get(`/documents/${document.id}/verification-links`).catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
          api.get(`/documents/${document.id}/tag-history`).catch(() => ({ data: [] })),
          document.workflow_id ? api.get(`/workflows/${document.workflow_id}`).catch(() => ({ data: null })) : Promise.resolve({ data: null })
        ]);
        setHistory(histRes.data);
        setClearances(clearRes.data);
        setAttachments(attachRes.data);
        setVersions(versionsRes.data);
        setVerificationLinks(vLinksRes.data || []);
        setTagHistory(tagHistRes.data || []);
        setWorkflow(wfRes.data);
      } catch (error) {
        console.error('Failed to fetch history:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchHistory();
  }, [document, user?.id]);

  // HOOK 2: Lock dashboard background scroll
  useEffect(() => {
    window.document.body.style.overflow = 'hidden';
    return () => {
      window.document.body.style.overflow = 'unset';
    };
  }, []);

  // HOOK 3: Native Event Listener for the perfect zoom
  useEffect(() => {
    const container = imageContainerRef.current;
    if (!container || !isImage) return;

    const handleNativeWheel = (e) => {
      e.preventDefault(); 
      if (e.deltaY < 0) {
        setScale(prev => Math.min(prev + 0.15, 5));
      } else {
        setScale(prev => Math.max(prev - 0.15, 0.5));
      }
    };

    container.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleNativeWheel);
  }, [isImage]);

  // HOOK 4: Calculate Progress Tracker Steps
  const progressSteps = React.useMemo(
    () => buildProgressSteps(workflow?.flow_structure, document?.metadata_tag),
    [workflow, document]
  );

  // A step's name in this document's workflow, for the outcome history
  const stepLabel = (nodeId) => {
    if (!nodeId || !workflow?.flow_structure) return null;
    let flow = workflow.flow_structure;
    if (typeof flow === 'string') { try { flow = JSON.parse(flow); } catch (e) { return null; } }
    return (flow?.nodes || []).find(n => n.id === nodeId)?.data?.label || null;
  };

  const getStepStatus = (step) => {
      if (document.status === 'Approved') return 'completed';
      if (document.status === 'Rejected' && document.current_node_id === step.id) return 'rejected';
      
      if (step.type === 'task') {
          const isDone = history.some(h => h.node_id === step.id && h.status === 'Approved');
          if (isDone) return 'completed';
          if (document.current_node_id === step.id) return 'current';
          
          // Fallback heuristic: if a node appears in history with 'Approved', we mark done. 
          // If the document is approved, all are done.
          return 'future';
      } else if (step.type === 'parallel_group') {
          const approvals = history.filter(h => h.node_id === step.id && h.status === 'Approved');
          if (approvals.length >= step.totalNeeded) return 'completed';
          if (document.current_node_id === step.id || approvals.length > 0) return 'current';
          return 'future';
      }
      return 'future';
  };

  // ==========================================
  // All hooks have safely run! NOW we can do our early return.
  // ==========================================
  if (!document) return null;

  const handleDownload = async (e, customUrl, customTitle) => {
    if (e) e.preventDefault();
    const targetUrl = customUrl || fileUrl;
    const isTargetPdf = targetUrl.toLowerCase().endsWith('.pdf');
    const isTargetImage = targetUrl.match(/\.(jpg|jpeg|png)$/i);
    const targetTitle = customTitle || document.title;
    
    try {
      const response = await fetch(targetUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = `Stamped_${targetTitle.replace(/\s+/g, '_')}${isTargetImage ? '.jpg' : isTargetPdf ? '.pdf' : '.pdf'}`;
      window.document.body.appendChild(link);
      link.click();
      window.document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Download failed:", error);
      showToast('error', 'Failed to download file. Ensure your server is running.');
    }
  };

  const toggleFullScreen = () => {
    if (!window.document.fullscreenElement) {
      viewerRef.current.requestFullscreen().catch(err => {
        showToast('error', `Fullscreen failed: ${err.message}`);
      });
    } else {
      window.document.exitFullscreen();
    }
  };

  const handleAttach = async () => {
    if (!attachFile) return;
    if (attachFile.size > 10 * 1024 * 1024) {
      showToast('error', 'File too large. Maximum size is 10 MB.');
      return;
    }
    setIsAttaching(true);
    const formData = new FormData();
    formData.append('file', attachFile);
    formData.append('description', attachDesc);
    try {
      await api.post(`/documents/${document.id}/attachments`, formData);
      showToast('success', 'File attached successfully!');
      setAttachFile(null);
      setAttachDesc('');
      const res = await api.get(`/documents/${document.id}/attachments`);
      setAttachments(res.data);
    } catch (err) {
      console.error(err);
      showToast('error', err.response?.data?.message || 'Failed to attach file.');
    } finally {
      setIsAttaching(false);
    }
  };

  const verifyChain = async () => {
    setIsVerifying(true);
    setShowVerifyModal(true);
    try {
      const res = await api.get(`/documents/${document.id}/verify-chain`);
      setChainVerification(res.data);
    } catch (err) {
      console.error(err);
      showToast('error', 'Verification failed.');
      setShowVerifyModal(false);
    } finally {
      setIsVerifying(false);
    }
  };

  const isAssignee = document.current_assignee_id === user?.id;
  const isAdmin = user?.role_id === 3;

  const refreshLinks = async () => setVerificationLinks((await api.get(`/documents/${document.id}/verification-links`)).data);

  const generateLink = async () => {
    setIsGeneratingLink(true);
    try {
      await api.post(`/documents/${document.id}/verification-link`, {
        purpose: newLinkPurpose,
        expires_in_days: newLinkExpiryDays,
        max_uses: newLinkMaxUses
      });
      showToast('success', 'Verification link created.');
      setNewLinkPurpose('');
      setNewLinkExpiryDays('');
      setNewLinkMaxUses('');
      await refreshLinks();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Could not create the link.');
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const revokeLink = async (link) => {
    if (!window.confirm('Revoke this link? It will no longer work.')) return;
    try {
      await api.patch(`/documents/verification-links/${link.id}/revoke`);
      await refreshLinks();
      showToast('success', 'Link revoked.');
    } catch (e) {
      showToast('error', 'Could not revoke the link.');
    }
  };

  const downloadStored = (e, path, title) => handleDownload(e, buildFileUrl(path.replace(/\\/g, '/')), title);
  const clearancesDone = clearances.filter(c => c.fulfilled_by_document_id).length;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center sm:p-4 z-[60]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <Toast {...toastMsg} />
      <div role="dialog" aria-modal="true" aria-label={document.title}
        className="page-in bg-surface text-gray-900 sm:border border-line sm:rounded-2xl shadow-dialog w-full max-w-6xl h-full sm:h-[90vh] flex flex-col overflow-hidden">

        <div className="px-5 sm:px-6 py-4 border-b border-line flex items-start sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-[-0.01em]">{document.title}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1">
              <StatusBadge status={document.status} />
              <span className="text-sm text-gray-500">Submitted {formatDateTime(document.created_at)}</span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="hidden sm:inline-flex mr-1"><Button size="sm" variant="secondary" icon="download" onClick={handleDownload}>Download</Button></span>
            <IconButton icon="download" label="Download" onClick={handleDownload} className="sm:hidden" />
            <IconButton icon="close" label="Close" onClick={onClose} />
          </div>
        </div>

        <div className="flex flex-col lg:flex-row flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">

          {/* The document itself */}
          <div ref={viewerRef} className="lg:w-[52%] h-[55vh] lg:h-auto shrink-0 bg-gray-100 p-4 sm:p-5 flex flex-col relative">
            <div className="flex-1 min-h-0">
              {isPdf ? (
                <iframe src={`${fileUrl}#toolbar=0`} title={document.title} className="paper w-full h-full rounded-md shadow-pop" />
              ) : isImage ? (
                <div ref={imageContainerRef} className="w-full h-full overflow-hidden flex items-center justify-center rounded-md cursor-zoom-in relative">
                  {scale !== 1 && (
                    <Button size="sm" variant="secondary" onClick={() => setScale(1)} className="absolute bottom-3 right-3 z-10">Reset zoom ({(scale * 100).toFixed(0)}%)</Button>
                  )}
                  <img
                    src={fileUrl}
                    alt={document.title}
                    style={{ transform: `scale(${scale})`, transition: 'transform 0.1s ease-out', transformOrigin: 'center' }}
                    className="paper max-w-full max-h-full shadow-pop pointer-events-none"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-sm text-gray-500">This file can't be shown here. Download it to view it.</div>
              )}
            </div>
            <div className="flex justify-end pt-3 -mb-1">
              <Button size="sm" variant="ghost" icon="expand" onClick={toggleFullScreen}>Full screen</Button>
            </div>
          </div>

          {/* Where it stands and what happened to it */}
          <div className="flex-1 min-w-0 lg:overflow-y-auto px-5 sm:px-7 py-6">

            {progressSteps.length > 0 && (
              <Section title="Progress">
                <ol>
                  {progressSteps.map((step, idx) => {
                    const last = idx === progressSteps.length - 1;
                    const line = !last && <span className="absolute left-[11px] top-7 bottom-1 w-px bg-gray-300" aria-hidden="true" />;
                    if (step.type === 'condition_note') {
                      return (
                        <li key={idx} className="relative flex gap-3.5 pb-4 last:pb-0">
                          {line}
                          <span className="w-[23px] flex justify-center shrink-0 pt-0.5"><Icon name="branch" className="w-4 h-4 text-gray-400" /></span>
                          <span className="text-sm text-gray-500 leading-[23px]">{step.label}</span>
                        </li>
                      );
                    }
                    const status = getStepStatus(step);
                    const look = STEP_LOOK[status];
                    const isParallel = step.type === 'parallel_group';
                    const approvals = isParallel ? history.filter(h => h.node_id === step.id && h.status === 'Approved').length : 0;
                    return (
                      <li key={idx} className="relative flex gap-3.5 pb-4 last:pb-0" aria-current={status === 'current' ? 'step' : undefined}>
                        {line}
                        <span className={`w-[23px] h-[23px] rounded-full flex items-center justify-center shrink-0 ${look.circle}`}>
                          {look.icon ? <Icon name={look.icon} className="w-3.5 h-3.5" strokeWidth={2.5} /> : status === 'current' && <span className="w-2 h-2 rounded-full bg-brand-500" />}
                        </span>
                        <div className="min-w-0">
                          <p className={`text-sm leading-[23px] ${look.text}`}>{step.label}</p>
                          {(isParallel || look.note) && (
                            <p className="text-[13px] text-gray-500">
                              {isParallel ? `${approvals} of ${step.totalNeeded} signed: ${step.subLabels.join(', ')}` : look.note}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </Section>
            )}

            {clearances.length > 0 && (
              <Section title="Required clearances" action={<span className="text-sm text-gray-500">{clearancesDone} of {clearances.length} done</span>}>
                <ul className="border border-line rounded-lg divide-y divide-line">
                  {clearances.map((c, idx) => (
                    <li key={idx} className="px-4 py-3 flex items-center gap-3">
                      <Icon name={c.fulfilled_by_document_id ? 'check' : 'clock'} className={`w-[18px] h-[18px] ${c.fulfilled_by_document_id ? 'text-green-600' : 'text-amber-600'}`} strokeWidth={1.8} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{c.required_workflow_name}</p>
                        <p className="text-[13px] text-gray-500 truncate">{c.fulfilled_by_document_id ? c.fulfilling_document_title : 'Waiting for a separate request to this service'}</p>
                      </div>
                      {c.fulfilled_by_document_id && <TextButton onClick={(e) => downloadStored(e, c.fulfilling_file_path, c.fulfilling_document_title)}>Download</TextButton>}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            <Section title="Approval history" action={<Button size="sm" variant="secondary" icon="shield" onClick={verifyChain}>Verify integrity</Button>}>
              {isLoading ? <p className="text-sm text-gray-500">Loading…</p> : history.length === 0 ? (
                <p className="text-sm text-gray-500">Nobody has acted on this document yet.</p>
              ) : (
                <ol className="space-y-5">
                  {history.map((entry, index) => {
                    const checks = Array.isArray(entry.checklist_confirmed) ? entry.checklist_confirmed : [];
                    return (
                      <li key={index}>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <p className="text-sm text-gray-900">
                            <span className="font-medium">{entry.approver_name}</span>{' '}
                            <span className={entry.status === 'Rejected' ? 'text-red-700' : 'text-gray-500'}>{String(entry.status).toLowerCase()}</span>
                          </p>
                          <span className="text-[13px] text-gray-500 tabular-nums">{formatDateTime(entry.created_at)}</span>
                        </div>
                        {entry.comments && <p className="text-sm text-gray-700 mt-1">{entry.comments}</p>}
                        {(entry.outcome || checks.length > 0) && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {entry.outcome && <Badge tone="brand">Outcome: {entry.outcome}</Badge>}
                            {checks.length > 0 && <Badge title={checks.join('\n')}>{checks.length} {checks.length > 1 ? 'checks' : 'check'} confirmed</Badge>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </Section>

            {(attachments.length > 0 || isAssignee) && (
              <Section title="Attachments">
                {attachments.length > 0 && (
                  <ul className="border border-line rounded-lg divide-y divide-line mb-4">
                    {attachments.map(att => (
                      <li key={att.id} className="px-4 py-3 flex items-center gap-3">
                        <Icon name="document" className="w-[18px] h-[18px] text-gray-400" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">{att.file_name}</p>
                          <p className="text-[13px] text-gray-500">{att.description && <>{att.description} · </>}{att.uploaded_by_name}, {formatDate(att.created_at)}</p>
                        </div>
                        <TextButton onClick={(e) => downloadStored(e, att.file_path, att.file_name)}>Download</TextButton>
                      </li>
                    ))}
                  </ul>
                )}
                {isAssignee && (
                  <div className="space-y-3">
                    <FilePicker file={attachFile} onChange={setAttachFile} accept=".pdf,application/pdf" hint="Supporting PDF, up to 10 MB" />
                    {attachFile && (
                      <div className="flex gap-2">
                        <input type="text" placeholder="Description (optional)" aria-label="Description" value={attachDesc} onChange={e => setAttachDesc(e.target.value)} className="field" />
                        <Button onClick={handleAttach} disabled={isAttaching}>{isAttaching ? 'Uploading…' : 'Attach'}</Button>
                      </div>
                    )}
                  </div>
                )}
              </Section>
            )}

            {(document.submitter_id === user?.id || isAdmin) && (
              <Section title="Verification links" action={<TextButton onClick={() => setShowVerificationLinksSection(!showVerificationLinksSection)}>{showVerificationLinksSection ? 'Hide' : 'Manage links'}</TextButton>}>
                <p className="text-sm text-gray-500 text-pretty">Share a link so anyone, such as an employer, can confirm this document is authentic.</p>
                {showVerificationLinksSection && (
                  <div className="mt-4 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input type="text" placeholder="Purpose, e.g. job application" aria-label="Purpose" value={newLinkPurpose} onChange={e => setNewLinkPurpose(e.target.value)} className="field sm:col-span-2" />
                      <input type="number" min="1" placeholder="Expires after (days)" aria-label="Expires after, in days" value={newLinkExpiryDays} onChange={e => setNewLinkExpiryDays(e.target.value)} className="field" />
                      <input type="number" min="1" placeholder="Maximum uses" aria-label="Maximum uses" value={newLinkMaxUses} onChange={e => setNewLinkMaxUses(e.target.value)} className="field" />
                    </div>
                    <Button onClick={generateLink} disabled={isGeneratingLink}>{isGeneratingLink ? 'Creating…' : 'Create link'}</Button>
                    {verificationLinks.length > 0 && (
                      <ul className="border border-line rounded-lg divide-y divide-line">
                        {verificationLinks.map(link => (
                          <li key={link.id} className={`px-4 py-3 ${link.is_revoked ? 'text-gray-500' : ''}`}>
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-sm font-medium truncate">{link.purpose || 'No purpose given'}</p>
                              {link.is_revoked ? <Badge tone="red">Revoked</Badge> : <TextButton tone="red" onClick={() => revokeLink(link)}>Revoke</TextButton>}
                            </div>
                            <p className="text-[13px] text-gray-500 mt-0.5">Created {formatDate(link.created_at)} · Used {link.access_count}{link.max_uses ? ` of ${link.max_uses}` : ''} {link.access_count === 1 && !link.max_uses ? 'time' : 'times'}</p>
                            {!link.is_revoked && (
                              <div className="flex items-center gap-1 mt-2">
                                <input readOnly value={link.url} aria-label="Link" onFocus={(e) => e.target.select()} className="field-sm flex-1 min-w-0 font-mono" />
                                <IconButton icon="copy" label="Copy link" onClick={() => { navigator.clipboard.writeText(link.url); showToast('success', 'Link copied.'); }} />
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </Section>
            )}

            {versions.length > 0 && (
              <Section title="Versions">
                <ul className="border border-line rounded-lg divide-y divide-line">
                  <li className="px-4 py-3 flex items-center justify-between gap-3">
                    <p className="text-sm font-medium">Version {versions.length + 1} <span className="font-normal text-gray-500">current</span></p>
                    <span className="text-[13px] text-gray-500">{formatDate(document.updated_at || document.created_at)}</span>
                  </li>
                  {[...versions].sort((a, b) => b.version_number - a.version_number).map((ver) => (
                    <li key={ver.id} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium">Version {ver.version_number}</p>
                        <span className="flex items-center gap-4">
                          {ver.file_path && <TextButton onClick={(e) => downloadStored(e, ver.file_path, `${document.title}_v${ver.version_number}`)}>Download</TextButton>}
                          <span className="text-[13px] text-gray-500">{formatDate(ver.created_at)}</span>
                        </span>
                      </div>
                      {ver.rejection_reason && <p className="text-sm text-gray-700 mt-1"><span className="text-red-700">Rejected:</span> {ver.rejection_reason}</p>}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {tagHistory.length > 0 && (
              <Section title="Outcomes">
                <ul className="space-y-3">
                  {tagHistory.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                      <p><span className="font-medium">{t.tag}</span> <span className="text-gray-500">chosen by {t.applied_by || 'the submitter'}{stepLabel(t.node_id) && ` at ${stepLabel(t.node_id)}`}</span></p>
                      <span className="text-[13px] text-gray-500 tabular-nums">{formatDateTime(t.created_at)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            <Section title="Text in this document">
              <p className="text-sm leading-6 text-gray-600 whitespace-pre-line max-h-40 overflow-y-auto">{(document.extracted_text || '').trim() || 'No text was found in this document.'}</p>
            </Section>
          </div>
        </div>
      </div>

      {showVerifyModal && (
        <Modal size="lg" title="Document integrity" subtitle="Every approval is signed and linked to the one before it." onClose={() => setShowVerifyModal(false)}
          footer={<Button variant="secondary" onClick={() => setShowVerifyModal(false)}>Close</Button>}>
          {isVerifying ? <Loading>Checking each signature…</Loading> : chainVerification ? (
            <div className="space-y-5">
              <Notice type={chainVerification.chain_valid ? 'success' : 'error'}>
                <p className="font-medium">{chainVerification.chain_valid ? 'No tampering found' : 'The approval records do not match'}</p>
                <p className="mt-0.5">
                  {chainVerification.chain_valid
                    ? 'Every approval matches its signature and follows on from the one before.'
                    : 'At least one signature or link differs from what was recorded. The history may have been altered.'}
                </p>
              </Notice>
              {chainVerification.file_intact !== null && chainVerification.file_intact !== undefined && (
                <Notice type={chainVerification.file_intact ? 'success' : 'warning'}>
                  {chainVerification.file_intact ? 'The file on record is exactly the one that was approved.' : 'The file has changed since it was last approved (for example, it was resubmitted).'}
                </Notice>
              )}
              {chainVerification.approvals.length === 0 ? <p className="text-sm text-gray-500">No approvals recorded yet.</p> : (
                <ol className="border border-line rounded-lg divide-y divide-line">
                  {chainVerification.approvals.map((app, idx) => (
                    <li key={idx} className="px-4 py-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                        <p className="text-sm font-medium">{app.order}. {app.status} <span className="font-normal text-gray-500">by user #{app.approver_id}</span></p>
                        <span className="text-[13px] text-gray-500 tabular-nums">{formatDateTime(app.timestamp)}</span>
                      </div>
                      {app.signed ? (
                        <div className="flex flex-wrap gap-x-6 gap-y-1 mt-1.5">
                          {[[app.signature_valid, 'Signature matches', 'Signature does not match'], [app.link_valid, 'Linked to the previous approval', 'Link to the previous approval is broken']].map(([ok, yes, no]) => (
                            <span key={yes} className={`flex items-center gap-1.5 text-[13px] ${ok ? 'text-gray-600' : 'text-red-700'}`}>
                              <Icon name={ok ? 'check' : 'close'} className={`w-4 h-4 ${ok ? 'text-green-600' : 'text-red-600'}`} strokeWidth={2} />{ok ? yes : no}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[13px] text-gray-500 mt-1">Logged but not signed, as with rejections and escalations.</p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ) : <Notice type="error">The check could not be completed.</Notice>}
        </Modal>
      )}
    </div>
  );
};

export default DocumentDetailsModal;
