import { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import DocumentDetailsModal from '../components/DocumentDetailsModal';
import DocumentUpload from '../components/DocumentUpload';
import AppShell from '../components/AppShell';
import Icon from '../components/Icon';
import {
    PageHeader, Card, CardHeader, Modal, Button, StatusBadge, StatStrip, TextButton, Notice,
    FilePicker, Segmented, ServiceGrid, EmptyState, Excerpt,
} from '../components/ui';
import { formatDate, timeAgo } from '../format';
import { describeService } from '../services';
import api from '../api';

// ─── Resubmit a rejected document ─────────────────────────────────────────────
const ResubmitModal = ({ docId, onClose, onSuccess }) => {
    const [file, setFile] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async () => {
        if (!file) return;
        setLoading(true);
        setError('');
        const fd = new FormData();
        fd.append('document', file);
        try {
            await api.put(`/documents/resubmit/${docId}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            onSuccess();
            onClose();
        } catch (err) {
            setError(err.response?.data?.message || 'Could not upload the file. Please try again.');
        } finally { setLoading(false); }
    };

    return (
        <Modal size="sm" title="Fix and resubmit" subtitle="Upload the corrected file. The review then starts again from the first step." onClose={onClose}
            footer={<>
                <Button variant="secondary" onClick={onClose}>Cancel</Button>
                <Button onClick={handleSubmit} disabled={loading || !file}>{loading ? 'Uploading…' : 'Resubmit'}</Button>
            </>}>
            {error && <Notice type="error" className="mb-4">{error}</Notice>}
            <FilePicker file={file} onChange={setFile} accept=".pdf,application/pdf" hint="PDF, up to 10 MB" />
        </Modal>
    );
};

// ─── Pages ────────────────────────────────────────────────────────────────────
const DocumentTitle = ({ doc, onOpen }) => (
    <>
        <button onClick={() => onOpen(doc)} className="text-left font-medium text-gray-900 hover:text-brand-600 transition-colors">{doc.title}</button>
        {parseInt(doc.total_prereqs || 0) > 0 && (
            <div className="flex items-center gap-2.5 mt-1.5">
                <div className="w-24 h-1 bg-gray-200 rounded-full overflow-hidden">
                    <div className="h-full bg-accent rounded-full" style={{ width: `${(doc.fulfilled_prereqs / doc.total_prereqs) * 100}%` }} />
                </div>
                <p className="text-[13px] text-gray-500">{doc.fulfilled_prereqs} of {doc.total_prereqs} clearances approved</p>
            </div>
        )}
    </>
);

const DashboardView = ({ user, stats, recentDocs, workflows, setViewingDoc, setActiveView }) => (
    <div className="space-y-8">
        <PageHeader title={`Welcome, ${user?.name?.split(' ')[0] || 'Student'}`} subtitle="Where your requests stand today."
            actions={<Button icon="plus" onClick={() => setActiveView('services')}>New request</Button>} />

        <StatStrip label="Your requests" items={[
            { label: 'Submitted', value: stats.total },
            { label: 'In review', value: stats.pending },
            { label: 'Approved', value: stats.approved },
            { label: 'Rejected', value: stats.rejected },
        ]} />

        {recentDocs.length === 0 ? (
            <EmptyState title="No requests yet" action={<Button onClick={() => setActiveView('services')}>Choose a service</Button>}>
                Pick a service, attach your document, and follow each approval here.
            </EmptyState>
        ) : (
            <Card className="overflow-hidden">
                <CardHeader title="Recent requests" actions={<TextButton onClick={() => setActiveView('my-docs')}>See all</TextButton>} />
                <table className="table-base">
                    <thead><tr><th>Request</th><th className="hidden md:table-cell">Service</th><th>Status</th><th className="hidden md:table-cell">Updated</th></tr></thead>
                    <tbody>
                        {recentDocs.map(doc => (
                            <tr key={doc.id}>
                                <td><DocumentTitle doc={doc} onOpen={setViewingDoc} /></td>
                                <td className="hidden md:table-cell text-gray-500">{workflows.find(w => w.id === doc.workflow_id)?.name || 'General'}</td>
                                <td><StatusBadge status={doc.status} /></td>
                                <td className="hidden md:table-cell text-gray-500 whitespace-nowrap">{timeAgo(doc.updated_at || doc.created_at)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Card>
        )}
    </div>
);

const ServicesView = ({ workflows, user, myDocs, setUploadWf }) => {
    const metaOf = (wf) => {
        const flow = typeof wf.flow_structure === 'string' ? JSON.parse(wf.flow_structure) : (wf.flow_structure || {});
        return flow.metadata || {};
    };
    const studentWorkflows = workflows.filter(wf => {
        const meta = metaOf(wf);

        // Drafts (Unpublished workflows) are hidden from students
        const isDraft = meta.isPublished === false || (meta.isPublished === undefined && meta.isComplete === false);
        if (isDraft) return false;

        const allowed = meta.allowedSubmitters || [];
        if (allowed.length === 0) return true; // Global service
        return allowed.includes(user.role_id);
    });

    // A service can require another one to be approved first
    const lockMessageFor = (wf) => {
        const prereqId = metaOf(wf).prerequisiteWorkflowId;
        if (!prereqId || myDocs.some(d => d.workflow_id === parseInt(prereqId) && d.status === 'Approved')) return '';
        const prereq = workflows.find(w => w.id === parseInt(prereqId));
        return `Opens once your “${prereq?.name || 'previous request'}” is approved.`;
    };

    return (
        <div>
            <PageHeader title="Services" subtitle="Choose what you would like to request." />
            {studentWorkflows.length === 0 ? (
                <EmptyState title="No services available">Please check back later or contact your administrator.</EmptyState>
            ) : (
                <ServiceGrid items={studentWorkflows.map(wf => ({
                    id: wf.id, name: wf.name, lockMessage: lockMessageFor(wf), onSelect: () => setUploadWf(wf),
                    description: describeService(wf),
                }))} />
            )}
        </div>
    );
};

const FILTERS = [['all', 'All'], ['Pending', 'In review'], ['Approved', 'Approved'], ['Rejected', 'Rejected']];

const MyDocsView = ({ myDocs, workflows, setViewingDoc, setResubmitId }) => {
    const [status, setStatus] = useState('all');
    const displayed = myDocs.filter(d => status === 'all' || d.status === status);

    return (
        <div>
            <PageHeader title="My documents" subtitle="Everything you have submitted." />
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <Segmented label="Status" options={FILTERS} value={status} onChange={setStatus} />
                <span className="text-sm text-gray-500">{displayed.length} of {myDocs.length}</span>
            </div>
            {displayed.length === 0 ? (
                <EmptyState>No documents with this status.</EmptyState>
            ) : (
                <Card className="overflow-hidden">
                    <table className="table-base">
                        <thead><tr><th>Document</th><th className="hidden md:table-cell">Service</th><th>Status</th><th className="hidden md:table-cell">Submitted</th><th className="hidden sm:table-cell w-px"><span className="sr-only">Actions</span></th></tr></thead>
                        <tbody>
                            {displayed.map(doc => (
                                <tr key={doc.id}>
                                    <td>
                                        <DocumentTitle doc={doc} onOpen={setViewingDoc} />
                                        {doc.status === 'Rejected' && <TextButton className="sm:hidden block mt-1.5" onClick={() => setResubmitId(doc.id)}>Fix and resubmit</TextButton>}
                                    </td>
                                    <td className="hidden md:table-cell text-gray-500">{workflows.find(w => w.id === doc.workflow_id)?.name || 'General'}</td>
                                    <td><StatusBadge status={doc.status} /></td>
                                    <td className="hidden md:table-cell text-gray-500 whitespace-nowrap">{formatDate(doc.created_at)}</td>
                                    <td className="hidden sm:table-cell text-right">
                                        {doc.status === 'Rejected'
                                            ? <Button size="sm" variant="secondary" onClick={() => setResubmitId(doc.id)}>Fix and resubmit</Button>
                                            : <TextButton tone="gray" onClick={() => setViewingDoc(doc)} aria-label={`Open ${doc.title}`}>Open</TextButton>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
            )}
        </div>
    );
};

const NotificationsView = ({ myDocs, setResubmitId, setViewingDoc }) => {
    const sections = [
        { status: 'Rejected', title: 'Needs your attention', icon: 'warning', color: 'text-red-600', text: 'Sent back. Fix the document and resubmit it.' },
        { status: 'Approved', title: 'Approved', icon: 'check', color: 'text-green-600', text: 'Every approval is complete.' },
        { status: 'Pending', title: 'In review', icon: 'clock', color: 'text-amber-600', text: "You'll be notified once a decision is made." },
    ].map(s => ({ ...s, docs: myDocs.filter(d => d.status === s.status).slice(0, 3) })).filter(s => s.docs.length > 0);

    return (
        <div>
            <PageHeader title="Notifications" subtitle="The latest on your requests." />
            {sections.length === 0 && <EmptyState title="No notifications yet">Submit a request to get started.</EmptyState>}
            <div className="space-y-8">
                {sections.map(s => (
                    <section key={s.status}>
                        <h2 className="text-[15px] font-semibold text-gray-900 mb-3">{s.title}</h2>
                        <Card>
                            <ul className="divide-y divide-line">
                                {s.docs.map(doc => (
                                    <li key={doc.id} className="px-5 py-4 flex items-start gap-3.5">
                                        <Icon name={s.icon} className={`w-[18px] h-[18px] mt-0.5 ${s.color}`} strokeWidth={1.8} />
                                        <div className="flex-1 min-w-0">
                                            <button onClick={() => setViewingDoc(doc)} className="text-left text-sm font-medium text-gray-900 hover:text-brand-600 transition-colors">{doc.title}</button>
                                            <p className="text-sm text-gray-500 mt-0.5">{s.text}</p>
                                            {s.status === 'Rejected' && <Button size="sm" variant="secondary" className="mt-3" onClick={() => setResubmitId(doc.id)}>Fix and resubmit</Button>}
                                        </div>
                                        <span className="text-[13px] text-gray-500 whitespace-nowrap">{timeAgo(doc.updated_at || doc.created_at)}</span>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    </section>
                ))}
            </div>
        </div>
    );
};

// ─── Main Student Portal ──────────────────────────────────────────────────────
const StudentPortal = () => {
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();
    const [activeView, setActiveView] = useState('dashboard');
    const [documents, setDocuments] = useState([]);
    const [workflows, setWorkflows] = useState([]);
    const [searchQuery, setSearch] = useState('');
    const [viewingDoc, setViewingDoc] = useState(null);
    const [uploadWf, setUploadWf] = useState(null);   // workflow chosen for upload
    const [resubmitId, setResubmitId] = useState(null);

    const fetchAll = async () => {
        try {
            const [docsRes, wfsRes] = await Promise.all([
                api.get('/documents'),
                api.get('/workflows'),
            ]);
            setDocuments(docsRes.data);
            setWorkflows(wfsRes.data);
        } catch (e) { console.error(e); }
    };

    useEffect(() => { fetchAll(); }, []);

    const myDocs = documents.filter(d => d.submitter_id === user?.id);
    const stats = {
        total: myDocs.length,
        pending: myDocs.filter(d => d.status === 'Pending').length,
        approved: myDocs.filter(d => d.status === 'Approved').length,
        rejected: myDocs.filter(d => d.status === 'Rejected').length,
    };
    const recentDocs = [...myDocs].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5);
    const filteredDocs = myDocs.filter(d => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        
        const workflowName = d.workflow_id ? workflows.find(w => w.id === d.workflow_id)?.name?.toLowerCase() : '';
        const workflowMatch = workflowName && workflowName.includes(q);

        return d.title?.toLowerCase().includes(q) || 
               d.extracted_text?.toLowerCase().includes(q) ||
               d.status?.toLowerCase().includes(q) ||
               (d.metadata_tag && d.metadata_tag.toLowerCase().includes(q)) ||
               workflowMatch;
    });

    const nav = [{
        items: [
            { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
            { id: 'my-docs', label: 'My documents', icon: 'document' },
            { id: 'services', label: 'Services', icon: 'services' },
            { id: 'notifications', label: 'Notifications', icon: 'bell' },
        ],
    }];

    const renderSearchResultsView = () => (
        <div>
            <PageHeader title={`Results for “${searchQuery}”`} subtitle={`${filteredDocs.length} ${filteredDocs.length === 1 ? 'document matches' : 'documents match'}.`}
                actions={<Button variant="secondary" onClick={() => setSearch('')}>Clear search</Button>} />
            {filteredDocs.length === 0 ? (
                <EmptyState title="Nothing found">Try a title, a status, a service, or words from inside the document.</EmptyState>
            ) : (
                <Card className="overflow-hidden">
                    <table className="table-base">
                        <thead><tr><th>Document</th><th>Status</th><th className="hidden sm:table-cell">Submitted</th></tr></thead>
                        <tbody>
                            {filteredDocs.map(doc => (
                                <tr key={doc.id}>
                                    <td>
                                        <DocumentTitle doc={doc} onOpen={setViewingDoc} />
                                        <Excerpt text={doc.extracted_text} query={searchQuery} />
                                    </td>
                                    <td><StatusBadge status={doc.status} /></td>
                                    <td className="hidden sm:table-cell text-gray-500 whitespace-nowrap">{formatDate(doc.created_at)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
            )}
        </div>
    );

    return (
        <AppShell
            user={user} role="Student" groups={nav} active={activeView} onNavigate={(id) => { setActiveView(id); setSearch(''); }}
            onLogout={() => { logout(); navigate('/login'); }}
            search={searchQuery} onSearch={setSearch} searchPlaceholder="Search your documents"
        >
            {searchQuery ? renderSearchResultsView() : (
                <>
                    {activeView === 'dashboard' && (
                        <DashboardView user={user} stats={stats} recentDocs={recentDocs} workflows={workflows} setViewingDoc={setViewingDoc} setActiveView={setActiveView} />
                    )}
                    {activeView === 'services' && <ServicesView workflows={workflows} user={user} myDocs={myDocs} setUploadWf={setUploadWf} />}
                    {activeView === 'my-docs' && <MyDocsView myDocs={myDocs} workflows={workflows} setViewingDoc={setViewingDoc} setResubmitId={setResubmitId} />}
                    {activeView === 'notifications' && <NotificationsView myDocs={myDocs} setResubmitId={setResubmitId} setViewingDoc={setViewingDoc} />}
                </>
            )}

            {uploadWf && (
                <Modal title={uploadWf.name} subtitle="Name your request and attach the document." onClose={() => setUploadWf(null)}>
                    <DocumentUpload forcedWorkflowId={uploadWf.id} onUploadSuccess={() => { setUploadWf(null); fetchAll(); setActiveView('my-docs'); }} />
                </Modal>
            )}

            {resubmitId && (
                <ResubmitModal docId={resubmitId} onClose={() => setResubmitId(null)} onSuccess={() => { fetchAll(); setResubmitId(null); }} />
            )}

            {viewingDoc && <DocumentDetailsModal document={viewingDoc} onClose={() => setViewingDoc(null)} />}
        </AppShell>
    );
};

export default StudentPortal;
