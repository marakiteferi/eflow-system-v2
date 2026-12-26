import { useContext, useEffect, useState, useCallback } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate, useParams } from 'react-router-dom';
import WorkflowBuilder from '../components/WorkflowBuilder';
import DocumentUpload from '../components/DocumentUpload';
import DocumentDetailsModal from '../components/DocumentDetailsModal';
import OfficeManager from '../components/OfficeManager';
import StudentPortal from './StudentPortal';
import api from '../api';
import AdminOverview from '../components/admin/AdminOverview';
import PeopleManager from '../components/admin/PeopleManager';
import PermissionsPanel from '../components/admin/PermissionsPanel';
import AuditLog from '../components/admin/AuditLog';
import AppShell from '../components/AppShell';
import Icon from '../components/Icon';
import {
  PageHeader, Card, CardHeader, Modal, Button, Badge, StatusBadge, StatStrip, TextButton, Notice, Toast,
  Field, FilePicker, ServiceGrid, EmptyState, Excerpt,
} from '../components/ui';
import { can, hasAnyAdminPower, accountType } from '../access';
import { formatDate, timeAgo } from '../format';
import { describeService } from '../services';

const Dashboard = () => {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();

  // Each page has its own address (/dashboard/tasks, /dashboard/people...), so links and the back button work
  const { page } = useParams();
  const activeTab = page || 'dashboard';
  const setActiveTab = useCallback((next) => navigate(next === 'dashboard' ? '/dashboard' : `/dashboard/${next}`), [navigate]);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [viewingDocument, setViewingDocument] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // NEW: upload state for staff services
  const [uploadWf, setUploadWf] = useState(null);

  const [myOffices, setMyOffices] = useState([]); // offices I work in (as head or officer)
  const [showAllRecent, setShowAllRecent] = useState(false);

  // NEW: Workflows state for the checklist logic
  const [workflows, setWorkflows] = useState([]);

  // Modal States
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpHint, setOtpHint] = useState('');
  const [savedSignature, setSavedSignature] = useState('');

  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectComment, setRejectComment] = useState('');
  const [showResubmitModal, setShowResubmitModal] = useState(false);
  const [resubmitDocId, setResubmitDocId] = useState(null);
  const [resubmitFile, setResubmitFile] = useState(null);
  const [isResubmitting, setIsResubmitting] = useState(false);

  // Loading States and Toasts
  const [isApproving, setIsApproving] = useState(false);
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [toastMessage, setToastMessage] = useState({ type: '', text: '' });

  const showToast = (type, text) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage({ type: '', text: '' }), 4000);
  };

  // Review step before signing: the step's required checklist and its decision outcomes
  const [showChecklistModal, setShowChecklistModal] = useState(false);
  const [currentChecklist, setCurrentChecklist] = useState([]);
  const [currentOutcomes, setCurrentOutcomes] = useState([]);
  const [chosenOutcome, setChosenOutcome] = useState('');
  const [approvalNote, setApprovalNote] = useState('');
  const [checkedItems, setCheckedItems] = useState([]);

  // NEW: In-app notifications
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Derive permissions securely (Preventing ID overlap with custom roles)
  const isStudent = user?.role_id === 1;
  const canDesignWorkflows = can(user, 'design_workflows');
  const canManageOffices = can(user, 'manage_offices');
  const canManagePeople = can(user, 'manage_people');
  const canViewAudit = can(user, 'view_audit_log');
  const showAdminOverview = hasAnyAdminPower(user);

  const fetchData = useCallback(async () => {
    try {
      const docResponse = await api.get('/documents');
      setDocuments(docResponse.data);
      if (!isStudent) {
        // Anyone who can be assigned a step needs the checklists and their signature
        const wfResponse = await api.get('/workflows');
        setWorkflows(wfResponse.data);
        const officesRes = await api.get('/offices/mine').catch(() => ({ data: [] }));
        setMyOffices(officesRes.data);
        const profileRes = await api.get('/auth/profile');
        if (profileRes.data?.signature_data) {
          setSavedSignature(profileRes.data.signature_data);
        }
      }
      // Always fetch notifications for logged-in users
      try {
        const notifRes = await api.get('/notifications');
        setNotifications(notifRes.data);
        setUnreadCount(notifRes.data.filter(n => !n.is_read).length);
      } catch (_) { /* non-critical */ }
    } catch (error) {
      console.error("Failed to fetch data", error);
    } finally {
      setDataLoaded(true);
    }
  }, [isStudent]);

  useEffect(() => {
    if (user) fetchData();
  }, [user, fetchData]);

  // Pages someone may not open (an old link, or a permission taken away) fall back to the dashboard
  const allowedPages = {
    dashboard: true, services: true, tasks: true, notifications: true,
    office: myOffices.length > 0,
    workflows: canDesignWorkflows,
    offices: canManageOffices,
    people: canManagePeople,
    permissions: canManagePeople,
    audit: canViewAudit,
  };
  // My Office depends on data still loading, so it is only refused once that has arrived
  const pageBlocked = allowedPages[activeTab] === undefined
    || (allowedPages[activeTab] === false && (activeTab !== 'office' || dataLoaded));

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // The workflow step this user is working on for `doc` (their own branch of a parallel review)
  const myStepNode = (doc) => {
    if (!doc?.workflow_id) return null;
    const wf = workflows.find(w => w.id === doc.workflow_id);
    if (!wf) return null;
    const flowData = typeof wf.flow_structure === 'string' ? JSON.parse(wf.flow_structure) : wf.flow_structure;
    let nodeId = doc.current_node_id;
    if (Array.isArray(doc.parallel_branch_data)) {
      const pending = doc.parallel_branch_data.filter(b => b.status === 'Pending');
      const myOfficeIds = myOffices.map(o => o.id);
      const branch = pending.find(b => b.assigneeId === user?.id)
        || pending.find(b => !b.assigneeId && b.officeId && myOfficeIds.includes(b.officeId))
        || pending.find(b => b.roleId != null && b.roleId === user?.role_id)
        || pending[0];
      nodeId = branch?.nodeId;
    }
    return (flowData?.nodes || []).find(n => n.id === nodeId) || null;
  };
  const listOf = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map(x => String(x).trim()).filter(Boolean);

  // Approving: confirm the step's checklist and choose its outcome first (the server checks both too)
  const handleRequestApproval = async (docId) => {
    const doc = documents.find(d => d.id === docId);
    setSelectedDocId(docId);
    const step = myStepNode(doc);
    const checklist = listOf(step?.data?.checklist);
    const outcomes = listOf(step?.data?.allowedTags);
    setCurrentChecklist(checklist);
    setCurrentOutcomes(outcomes);
    setCheckedItems([]);
    const preset = doc?.metadata_tag || '';
    setChosenOutcome(outcomes.find(o => o.toLowerCase() === String(preset).toLowerCase()) || '');
    setApprovalNote('');
    if (checklist.length > 0 || outcomes.length > 0) setShowChecklistModal(true);
    else proceedToOtp(docId);
  };

  const proceedToOtp = async (docId) => {
    setIsRequestingOtp(true);
    try {
      const res = await api.post('/approvals/request-otp', { documentId: docId });
      // Without SMTP (local demo), the server returns the code in its message
      setOtpHint(res.data?.message?.includes('dev mode') ? res.data.message : '');
      setShowChecklistModal(false);
      setShowOtpModal(true);
    } catch (err) {
      console.error(err);
      showToast('error', err.response?.data?.message || 'Failed to request OTP');
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleSubmitOtp = async () => {
    setIsApproving(true);
    const signatureDrawing = savedSignature || null;
    try {
      await api.post('/approvals/approve', {
        documentId: selectedDocId, otp: otpInput, comments: approvalNote.trim() || 'Verified by Staff', signatureDrawing,
        checklist: currentChecklist, outcome: chosenOutcome || undefined,
      });
      setShowOtpModal(false);
      setOtpInput('');
      fetchData();
      showToast('success', 'Approved successfully!');
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Invalid OTP');
    } finally {
      setIsApproving(false);
    }
  };

  const openRejectModal = (docId) => {
    setSelectedDocId(docId);
    setRejectComment('');
    setShowRejectModal(true);
  };

  const handleRejectSubmit = async () => {
    if (!rejectComment.trim()) return showToast('error', 'Reason required.');
    setIsRejecting(true);
    try {
      await api.post('/approvals/reject', { documentId: selectedDocId, comments: rejectComment });
      setShowRejectModal(false);
      setRejectComment('');
      fetchData();
      showToast('success', 'Document rejected.');
    } catch (error) {
      console.error(error);
      showToast('error', 'Failed to reject document.');
    } finally {
      setIsRejecting(false);
    }
  };

  const openResubmitModal = (docId) => {
    setResubmitDocId(docId);
    setResubmitFile(null);
    setShowResubmitModal(true);
  };

  const handleResubmit = async () => {
    if (!resubmitFile) return showToast('error', 'Please select a new file.');
    setIsResubmitting(true);
    const formData = new FormData();
    formData.append('document', resubmitFile);

    try {
      await api.put(`/documents/resubmit/${resubmitDocId}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast('success', 'Document successfully resubmitted!');
      setShowResubmitModal(false);
      setResubmitFile(null);
      fetchData();
    } catch (error) {
      showToast('error', 'Failed to resubmit document.');
    } finally {
      setIsResubmitting(false);
    }
  };

  const filteredDocs = documents.filter(doc => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    const titleMatch = doc.title?.toLowerCase().includes(query);
    const textMatch = doc.extracted_text?.toLowerCase().includes(query);
    const statusMatch = doc.status?.toLowerCase().includes(query);
    const idString = doc.id ? doc.id.toString() : '';
    const idMatch = idString.includes(query) || `tsk-${idString.substring(0, 4)}`.includes(query);
    const workflowName = doc.workflow_id ? workflows.find(w => w.id === doc.workflow_id)?.name?.toLowerCase() : '';
    const workflowMatch = workflowName && workflowName.includes(query);
    
    return titleMatch || textMatch || statusMatch || idMatch || workflowMatch;
  });

  // The outcomes the reviewer can choose at this step (e.g. Undergraduate / Postgraduate)
  const getNodeAllowedTags = (doc) => listOf(myStepNode(doc)?.data?.allowedTags);

  // Which of approve / send back / attach files the step allows
  const getNodeAllowedActions = (doc) => {
    const allowed = myStepNode(doc)?.data?.allowedActions;
    return Array.isArray(allowed) ? allowed : ['approve', 'reject'];
  };

  const renderDashboardView = () => {
    const waitingForMe = documents.filter(isMyPendingTask).length;
    const myRequests = documents.filter(d => d.submitter_id === user?.id);
    const myInReview = myRequests.filter(d => d.status === 'Pending').length;
    const approvedDocs = documents.filter(d => d.status === 'Approved').length;
    const rejectedDocs = documents.filter(d => d.status === 'Rejected').length;
    const myRoles = (user?.offices || []).map(o => `${o.is_head ? 'Head' : (o.position_name || 'Officer')}, ${o.name}`);
    const recent = showAllRecent ? documents : documents.slice(0, 5);

    return (
      <div className="space-y-8">
        <PageHeader
          title={`Welcome back, ${user?.name?.split(' ')[0] || ''}`}
          subtitle={myRoles.length > 0 ? myRoles.join(' · ') : accountType(user)}
          actions={<Button icon="plus" onClick={() => setActiveTab('services')}>New request</Button>}
        />

        <StatStrip label="Your documents" items={[
          { label: 'Waiting for me', value: waitingForMe },
          { label: 'My requests in review', value: myInReview },
          { label: 'Approved', value: approvedDocs },
          { label: 'Rejected', value: rejectedDocs },
        ]} />

        {showAdminOverview && <AdminOverview />}

        <Card className="overflow-hidden">
          <CardHeader title="Recent documents" actions={documents.length > 5 && (
            <TextButton onClick={() => setShowAllRecent(!showAllRecent)}>{showAllRecent ? 'Show fewer' : `Show all ${documents.length}`}</TextButton>
          )} />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Status</th>
                  <th className="hidden sm:table-cell">Submitted</th>
                  <th className="w-px"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {recent.map(doc => (
                  <tr key={doc.id}>
                    <td>
                      <button onClick={() => setViewingDocument(doc)} className="text-left font-medium text-gray-900 hover:text-brand-600 transition-colors">{doc.title}</button>
                      {(doc.submitter_id === user.id || doc.metadata_tag) && (
                        <p className="text-[13px] text-gray-500 mt-0.5">{doc.submitter_id === user.id ? 'My submission' : `Outcome: ${doc.metadata_tag}`}</p>
                      )}
                    </td>
                    <td><StatusBadge status={doc.status} /></td>
                    <td className="hidden sm:table-cell text-gray-500 whitespace-nowrap">{formatDate(doc.created_at)}</td>
                    <td className="text-right">
                      {doc.status === 'Rejected' && doc.submitter_id === user.id
                        ? <Button size="sm" variant="secondary" onClick={() => openResubmitModal(doc.id)}>Fix and resubmit</Button>
                        : <TextButton tone="gray" onClick={() => setViewingDocument(doc)} aria-label={`Open ${doc.title}`}>Open</TextButton>}
                    </td>
                  </tr>
                ))}
                {documents.length === 0 && (
                  <tr><td colSpan="4" className="!py-12 text-center text-gray-500">{dataLoaded ? 'Nothing here yet. Documents you submit or review will appear here.' : 'Loading…'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  };

  const renderTasksView = () => {
    const tasks = documents.filter(isMyPendingTask);
    return (
      <div>
        <PageHeader title="Tasks" subtitle="Documents waiting on you, or in your office's queue to claim." />
        {tasks.length === 0 ? (
          <EmptyState title={dataLoaded ? 'Nothing is waiting on you' : 'Loading…'}>{dataLoaded && 'New documents appear here as soon as they reach you or your office.'}</EmptyState>
        ) : (
          <Card>
            <ul className="divide-y divide-line">{tasks.map(renderTask)}</ul>
          </Card>
        )}
      </div>
    );
  };

  const renderTask = (doc) => {
    const allowedTags = getNodeAllowedTags(doc);
    const officeStep = officeStepFor(doc);
    // Someone else in the office has claimed it: show it, but leave the actions to them
    const allowedActions = officeStep && !officeStep.canAct ? [] : getNodeAllowedActions(doc);
    const currentTag = doc.metadata_tag || '';
    const stepChecklist = listOf(myStepNode(doc)?.data?.checklist);
    const where = officeStep
      ? [officeStep.office.name, officeStep.position?.name].filter(Boolean).join(', ')
      : Array.isArray(doc.parallel_branch_data) ? 'Parallel review' : null;
    const who = !officeStep
      ? (Array.isArray(doc.parallel_branch_data) ? 'Your branch' : doc.current_assignee_id === user?.id ? 'Assigned to you' : 'Assigned to your role')
      : officeStep.headStep
        ? (officeStep.mine ? 'Head of office sign-off, assigned to you' : `Head of office sign-off, ${doc.current_assignee_name || 'the head'}`)
        : officeStep.unclaimed ? 'Unclaimed' : officeStep.mine ? 'Claimed by you' : `Claimed by ${doc.current_assignee_name || 'a colleague'}`;

    return (
      <li key={doc.id} className="px-5 py-4 flex flex-col md:flex-row md:items-center gap-4">
        <div className="min-w-0 flex-1">
          <button onClick={() => setViewingDocument(doc)} className="text-left text-[15px] font-medium text-gray-900 hover:text-brand-600 transition-colors">{doc.title}</button>
          <p className="text-[13px] leading-5 text-gray-500 mt-0.5">
            {where && <>{where} · </>}
            <span className={officeStep?.unclaimed ? 'text-amber-700' : ''}>{who}</span>
            {' · '}Submitted {formatDate(doc.created_at)} · #{doc.id.toString().substring(0, 4)}
          </p>
          {(currentTag || allowedTags.length > 0 || stepChecklist.length > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {currentTag && <Badge tone="brand" title="Outcome chosen at an earlier step">Outcome: {currentTag}</Badge>}
              {allowedTags.length > 0 && <Badge title={allowedTags.join(' / ')}>Decide: {allowedTags.join(' / ')}</Badge>}
              {stepChecklist.length > 0 && <Badge title={stepChecklist.join('\n')}>{stepChecklist.length} {stepChecklist.length === 1 ? 'check' : 'checks'} before signing</Badge>}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 md:justify-end">
          {officeStep && !officeStep.unclaimed && !officeStep.headStep && (officeStep.mine || officeStep.office.i_am_head) && (
            <Button size="sm" variant="ghost" onClick={() => handleClaim(doc.id, true)} title="Put it back in the office queue">Release</Button>
          )}
          {allowedActions.includes('attach_documents') && <Button size="sm" variant="ghost" onClick={() => setViewingDocument(doc)}>Attach</Button>}
          {officeStep?.canClaim && <Button size="sm" variant="secondary" onClick={() => handleClaim(doc.id)}>Claim</Button>}
          {allowedActions.includes('reject') && <Button size="sm" variant="secondary" onClick={() => openRejectModal(doc.id)}>Reject</Button>}
          {allowedActions.includes('approve') && <Button size="sm" onClick={() => handleRequestApproval(doc.id)}>Approve</Button>}
        </div>
      </li>
    );
  };

  // A document is in my queue if it's pending and waiting on me: directly, through my role,
  // or as one of the open branches of a parallel step.
  const isMyPendingTask = (d) => {
    if (d.status !== 'Pending' || d.resume_at) return false;
    const step = officeStepFor(d);
    if (step) return true; // in one of my offices' queues (claimed or not)
    const matches = (assigneeId, roleId, departmentId) => {
      if (assigneeId) return assigneeId === user?.id;
      return roleId != null && roleId === user?.role_id && (!departmentId || departmentId === user?.department_id);
    };
    if (Array.isArray(d.parallel_branch_data)) {
      return d.parallel_branch_data.some(b => b.status === 'Pending' && matches(b.assigneeId, b.roleId, b.departmentId));
    }
    return matches(d.current_assignee_id, d.current_role_id, d.current_department_id);
  };

  // If the document is waiting in one of my offices, describe that step:
  // { office, assigneeId, mine (claimed by me), unclaimed, canAct }
  const officeStepFor = (d) => {
    if (d.status !== 'Pending' || d.resume_at) return null;
    const flowNodes = (() => {
      const wf = workflows.find(w => w.id === d.workflow_id);
      const flow = wf ? (typeof wf.flow_structure === 'string' ? JSON.parse(wf.flow_structure) : wf.flow_structure) : null;
      return flow?.nodes || [];
    })();
    const describe = (officeId, assigneeId, nodeId, positionId) => {
      const office = myOffices.find(o => o.id === officeId);
      if (!office) return null;
      const mine = assigneeId === user?.id;
      // Steps for the office head don't go through the shared queue
      const headStep = flowNodes.find(n => n.id === nodeId)?.data?.officePosition === 'head';
      // A step for one position: only its holders (and the head) can claim or act on it
      const position = positionId ? (office.positions || []).find(p => p.id === positionId) : null;
      const myPosition = office.members?.find(m => m.id === user?.id)?.position_id;
      const eligible = !positionId || myPosition === positionId || office.i_am_head;
      const unclaimed = !assigneeId && !headStep;
      return { office, assigneeId, mine, headStep, position, unclaimed, canClaim: unclaimed && eligible, canAct: (!assigneeId && eligible) || mine || office.i_am_head };
    };
    if (Array.isArray(d.parallel_branch_data)) {
      for (const b of d.parallel_branch_data) {
        if (b.status === 'Pending' && b.officeId) {
          const step = describe(b.officeId, b.assigneeId, b.nodeId, b.positionId);
          if (step && (step.mine || step.canClaim)) return step;
        }
      }
      for (const b of d.parallel_branch_data) {
        if (b.status === 'Pending' && b.officeId) { const step = describe(b.officeId, b.assigneeId, b.nodeId, b.positionId); if (step) return step; }
      }
      return null;
    }
    return d.current_office_id ? describe(d.current_office_id, d.current_assignee_id, d.current_node_id, d.current_position_id) : null;
  };

  const handleClaim = async (docId, release = false) => {
    try {
      const res = await api.post(`/offices/queue/${docId}/${release ? 'release' : 'claim'}`);
      showToast('success', res.data.message);
      fetchData();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Could not update the claim.');
      fetchData();
    }
  };

  const renderServicesView = () => {
    // Filter workflows based on user's role
    // Admins can see all workflows regardless of allowedSubmitters restriction
    const staffWorkflows = workflows.filter(wf => {
      const flowData = typeof wf.flow_structure === 'string' ? JSON.parse(wf.flow_structure) : (wf.flow_structure || {});
      const meta = flowData.metadata || {};
      
      // Drafts (Unpublished workflows) are hidden from the services list entirely
      const isDraft = meta.isPublished === false || (meta.isPublished === undefined && meta.isComplete === false);
      if (isDraft) return false;

      if (canDesignWorkflows) return true; // Workflow designers see every live workflow, to try them

      const allowed = meta.allowedSubmitters || [];
      if (allowed.length === 0) return true; // Global service
      return allowed.includes(user.role_id);
    });

    return (
      <div>
        <PageHeader title="Services" subtitle="Choose what you would like to request. You will see the services open to your account type." />
        {staffWorkflows.length === 0 ? (
          <EmptyState title="No services available">No published service is open to your account type yet.</EmptyState>
        ) : (
          <ServiceGrid items={staffWorkflows.map(wf => ({
            id: wf.id, name: wf.name, onSelect: () => setUploadWf(wf),
            description: describeService(wf),
          }))} />
        )}
      </div>
    );
  };

  const renderNotificationsView = () => {
    const TYPE = {
      success: { icon: 'check', color: 'text-green-600' },
      danger: { icon: 'warning', color: 'text-red-600' },
      warning: { icon: 'clock', color: 'text-amber-600' },
      info: { icon: 'document', color: 'text-gray-500' },
    };
    // Some notifications start with an emoji; the icon beside them already says it
    const plain = (text) => String(text || '').replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '');
    const markAllRead = async () => {
      try {
        await api.patch('/notifications/mark-all-read');
        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        setUnreadCount(0);
      } catch (err) {
        showToast('error', 'Failed to mark notifications as read.');
      }
    };
    const markOneRead = async (id) => {
      try {
        await api.patch(`/notifications/${id}/read`);
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch (_) {}
    };

    return (
      <div>
        <PageHeader title="Notifications" subtitle="Updates on your requests and on the documents waiting for you."
          actions={unreadCount > 0 && <Button variant="secondary" onClick={markAllRead}>Mark all as read</Button>} />

        {notifications.length === 0 ? (
          <EmptyState title="You're all caught up">New updates will appear here.</EmptyState>
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-line">
              {notifications.map(notif => {
                const type = TYPE[notif.type] || TYPE.info;
                return (
                  <li key={notif.id}>
                    <button
                      onClick={() => {
                        if (!notif.is_read) markOneRead(notif.id);
                        if (notif.document_id) {
                          const doc = documents.find(d => d.id === notif.document_id);
                          if (doc) setViewingDocument(doc);
                        }
                      }}
                      className="w-full text-left px-5 py-4 flex items-start gap-3.5 hover:bg-gray-50 transition-colors"
                    >
                      <Icon name={type.icon} className={`w-[18px] h-[18px] mt-0.5 ${type.color}`} strokeWidth={1.8} />
                      <span className="flex-1 min-w-0">
                        <span className={`block text-sm ${notif.is_read ? 'text-gray-600' : 'font-medium text-gray-900'}`}>{plain(notif.title)}</span>
                        <span className="block text-sm text-gray-500 mt-0.5">{plain(notif.body)}</span>
                      </span>
                      <span className="flex items-center gap-2.5 shrink-0 text-[13px] text-gray-500 whitespace-nowrap">
                        {timeAgo(notif.created_at)}
                        <span className={`w-2 h-2 rounded-full ${notif.is_read ? '' : 'bg-brand-500'}`} title={notif.is_read ? undefined : 'Unread'} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
    );
  };

  const renderSearchResultsView = () => (
    <div>
      <PageHeader title={`Results for “${searchQuery}”`} subtitle={`${filteredDocs.length} ${filteredDocs.length === 1 ? 'document matches' : 'documents match'}.`}
        actions={<Button variant="secondary" onClick={() => setSearchQuery('')}>Clear search</Button>} />
      {filteredDocs.length === 0 ? (
        <EmptyState title="Nothing found">Try a title, a status, a service, or words from inside the document.</EmptyState>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>Document</th><th className="hidden sm:table-cell">Kind</th><th>Status</th></tr></thead>
              <tbody>
                {filteredDocs.map(doc => (
                  <tr key={doc.id}>
                    <td>
                      <button onClick={() => setViewingDocument(doc)} className="text-left font-medium text-gray-900 hover:text-brand-600 transition-colors">{doc.title}</button>
                      <Excerpt text={doc.extracted_text} query={searchQuery} />
                    </td>
                    <td className="hidden sm:table-cell text-gray-500 whitespace-nowrap">
                      {doc.status === 'Pending' && doc.submitter_id !== user?.id ? 'Task' : 'Document'} #{doc.id.toString().substring(0, 4)}
                    </td>
                    <td><StatusBadge status={doc.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );

  // ── Students get redirected to the new dedicated student portal ──────────
  if (isStudent) return <StudentPortal />;

  const go = (id) => { setActiveTab(id); setSearchQuery(''); };
  const item = (id, label, icon, count = 0) => ({ id, label, icon, count });
  const navGroups = [
    { title: 'Work', items: [
      item('dashboard', 'Dashboard', 'dashboard'),
      item('tasks', 'Tasks', 'tasks', documents.filter(isMyPendingTask).length),
      item('services', 'Services', 'services'),
      item('notifications', 'Notifications', 'bell', unreadCount),
      ...(myOffices.length > 0 ? [item('office', 'My office', 'office')] : []),
    ] },
    { title: 'Administration', items: [
      ...(canDesignWorkflows ? [item('workflows', 'Workflows', 'workflow')] : []),
      ...(canManageOffices ? [item('offices', 'Offices and positions', 'offices')] : []),
      ...(canManagePeople ? [item('people', 'People', 'people'), item('permissions', 'Permissions', 'lock')] : []),
      ...(canViewAudit ? [item('audit', 'Audit log', 'document')] : []),
    ] },
  ].filter(g => g.items.length > 0);

  // The builder fills the window, so it sits outside the page frame's margins
  const showBuilder = activeTab === 'workflows' && !searchQuery && !pageBlocked;

  return (
    <AppShell
      user={user} role={accountType(user)} groups={navGroups} active={activeTab} onNavigate={go} onLogout={handleLogout}
      search={searchQuery} onSearch={setSearchQuery} searchPlaceholder={activeTab === 'tasks' ? 'Search by title, ID or status' : 'Search documents and tasks'}
      unread={unreadCount} bare={showBuilder}
    >
      <Toast {...toastMessage} />

            {searchQuery ? renderSearchResultsView() : pageBlocked ? (
              <EmptyState title="This page isn't available to you" action={<Button onClick={() => go('dashboard')}>Back to the dashboard</Button>}>
                It may need a permission you don't have. Ask an administrator if you think you should have access.
              </EmptyState>
            ) : (
              <>
                {activeTab === 'dashboard' && renderDashboardView()}
                {activeTab === 'services' && renderServicesView()}
                {activeTab === 'tasks' && renderTasksView()}
                {activeTab === 'notifications' && renderNotificationsView()}
                {activeTab === 'office' && (
                  <div className="space-y-6">
                    <PageHeader
                      title="My office"
                      subtitle={myOffices.some(o => o.i_am_head)
                        ? `You head ${myOffices.filter(o => o.i_am_head).map(o => o.name).join(' and ')}: set up its positions, add officers and say who covers when someone is away. Documents sent to an office appear in Tasks for the right people to claim.`
                        : 'Documents sent to your office, or to your position in it, appear in Tasks where you can claim them.'}
                    />
                    <OfficeManager mode="mine" showToast={showToast} />
                  </div>
                )}
                {activeTab === 'workflows' && (
                  <WorkflowBuilder onExit={() => go('dashboard')} />
                )}
                {activeTab === 'offices' && (
                  <div className="space-y-6">
                    <PageHeader
                      title="Offices and positions"
                      subtitle="Every office has a head, positions such as Deputy or Cashier, and officers. Workflow steps go to an office or a position in it, and late work escalates up the office."
                    />
                    <OfficeManager mode="admin" showToast={showToast} />
                  </div>
                )}
                {activeTab === 'people' && <PeopleManager showToast={showToast} />}
                {activeTab === 'permissions' && <PermissionsPanel showToast={showToast} onOpenPeople={() => go('people')} />}
                {activeTab === 'audit' && <AuditLog showToast={showToast} />}
              </>
            )}

        {/* MODAL 1: REVIEW BEFORE SIGNING (outcome + required checklist) */}
        {showChecklistModal && (() => {
          const ready = checkedItems.length === currentChecklist.length && (currentOutcomes.length === 0 || chosenOutcome);
          const doc = documents.find(d => d.id === selectedDocId);
          return (
            <Modal
              title="Review before signing"
              subtitle={doc ? doc.title : undefined}
              onClose={() => setShowChecklistModal(false)}
              footer={<>
                <Button variant="secondary" onClick={() => setShowChecklistModal(false)}>Cancel</Button>
                <Button onClick={() => proceedToOtp(selectedDocId)} disabled={!ready || isRequestingOtp}>
                  {isRequestingOtp ? 'Sending code...' : 'Continue to sign'}
                </Button>
              </>}
            >
              {currentOutcomes.length > 0 && (
                <div className="mb-5">
                  <p className="text-sm font-semibold text-gray-900">Decision</p>
                  <p className="text-xs text-gray-500 mb-2">Choose the outcome of this step. Later steps can route the document on it.</p>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Outcome">
                    {currentOutcomes.map(o => (
                      <button key={o} type="button" role="radio" aria-checked={chosenOutcome === o}
                        onClick={() => setChosenOutcome(o)}
                        className={`h-9 px-3.5 rounded-lg text-sm font-medium border transition-colors ${chosenOutcome === o ? 'bg-accent border-accent text-white' : 'bg-surface border-gray-300 text-gray-700 hover:border-gray-400'}`}>
                        {o}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {currentChecklist.length > 0 && (
                <div className="mb-5">
                  <div className="flex items-baseline justify-between mb-2">
                    <p className="text-sm font-semibold text-gray-900">Required checks</p>
                    <span className="text-xs text-gray-500">{checkedItems.length} of {currentChecklist.length} confirmed</span>
                  </div>
                  <div className="border border-line rounded-lg divide-y divide-line overflow-hidden">
                    {currentChecklist.map((item, idx) => (
                      <label key={idx} className="flex items-start gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors">
                        <input
                          type="checkbox"
                          className="mt-0.5 w-4 h-4"
                          checked={checkedItems.includes(idx)}
                          onChange={(e) => {
                            if (e.target.checked) setCheckedItems([...checkedItems, idx]);
                            else setCheckedItems(checkedItems.filter(i => i !== idx));
                          }}
                        />
                        <span className="text-sm text-gray-800 leading-snug">{item}</span>
                      </label>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-2">Your confirmations are saved with your signature in the document history.</p>
                </div>
              )}

              <label className="block">
                <span className="text-sm font-medium text-gray-900">Note (optional)</span>
                <textarea rows="2" value={approvalNote} onChange={(e) => setApprovalNote(e.target.value)}
                  placeholder="Anything the next reviewer should know"
                  className="field mt-1.5" />
              </label>
            </Modal>
          );
        })()}

        {/* MODAL 2: ONE-TIME CODE AND SIGNATURE */}
        {showOtpModal && (
          <Modal size="sm" title="Sign and approve" subtitle="Enter the one-time code we sent to your email." onClose={() => setShowOtpModal(false)}
            footer={<>
              <Button variant="secondary" onClick={() => setShowOtpModal(false)}>Cancel</Button>
              <Button onClick={handleSubmitOtp} disabled={isApproving || !savedSignature}>{isApproving ? 'Signing…' : 'Sign and approve'}</Button>
            </>}
          >
            <div className="space-y-4">
              {otpHint && <Notice>{otpHint}</Notice>}
              <input type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="000000" aria-label="One-time code"
                className="field !h-14 text-center text-2xl font-medium tracking-[0.35em] tabular-nums" value={otpInput} onChange={(e) => setOtpInput(e.target.value)} />
              {/* The signature always comes from the profile */}
              {savedSignature ? (
                <div>
                  <p className="text-[13px] text-gray-500 mb-1.5">Your registered signature will be applied</p>
                  <div className="paper border border-line rounded-lg p-3"><img src={savedSignature} alt="Your registered signature" className="h-16 mx-auto object-contain" /></div>
                </div>
              ) : (
                <Notice type="warning">You have no signature yet. <button onClick={() => navigate('/profile')} className="font-medium underline underline-offset-2">Register one in your profile</button> before approving documents.</Notice>
              )}
            </div>
          </Modal>
        )}

        {/* MODAL 3: REJECT */}
        {showRejectModal && (
          <Modal size="sm" title="Reject this document" subtitle="The applicant sees your reason and can fix and resubmit." onClose={() => setShowRejectModal(false)}
            footer={<>
              <Button variant="secondary" onClick={() => setShowRejectModal(false)}>Cancel</Button>
              <Button variant="danger" onClick={handleRejectSubmit} disabled={isRejecting}>{isRejecting ? 'Rejecting…' : 'Reject document'}</Button>
            </>}
          >
            <Field label="Reason">
              <textarea autoFocus className="field" rows="4" placeholder="What needs to change?" value={rejectComment} onChange={(e) => setRejectComment(e.target.value)} />
            </Field>
          </Modal>
        )}

        {/* MODAL 4: RESUBMIT */}
        {showResubmitModal && (
          <Modal size="sm" title="Fix and resubmit" subtitle="Upload the corrected file. The review then starts again from the first step." onClose={() => setShowResubmitModal(false)}
            footer={<>
              <Button variant="secondary" onClick={() => setShowResubmitModal(false)}>Cancel</Button>
              <Button onClick={handleResubmit} disabled={isResubmitting}>{isResubmitting ? 'Uploading…' : 'Resubmit'}</Button>
            </>}
          >
            <FilePicker file={resubmitFile} onChange={setResubmitFile} accept=".pdf,application/pdf" hint="PDF, up to 10 MB" />
          </Modal>
        )}

        {/* DOCUMENT VIEWER */}
        {viewingDocument && <DocumentDetailsModal document={viewingDocument} onClose={() => setViewingDocument(null)} />}

        {/* NEW REQUEST */}
        {uploadWf && (
          <Modal title={uploadWf.name} subtitle="Name your request and attach the document." onClose={() => setUploadWf(null)}>
            <DocumentUpload onUploadSuccess={() => { setUploadWf(null); fetchData(); setActiveTab('tasks'); }} forcedWorkflowId={uploadWf.id} />
          </Modal>
        )}
    </AppShell>
  );
};

export default Dashboard;