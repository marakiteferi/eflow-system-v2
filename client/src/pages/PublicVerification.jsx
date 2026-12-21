import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';
import Icon from '../components/Icon';
import { LogoMark } from '../components/ui';
import { formatDate, formatDateTime } from '../format';

const Frame = ({ children }) => (
  <div className="min-h-screen bg-sidebar px-4 py-8 sm:py-14">
    <div className="max-w-[680px] mx-auto">
      <p className="flex items-center gap-2.5 text-[15px] font-semibold text-gray-900 mb-6"><LogoMark /> E-Flow <span className="font-normal text-gray-500">Document verification</span></p>
      {children}
    </div>
  </div>
);

const Row = ({ label, children }) => (
  <div className="sm:grid sm:grid-cols-[180px_minmax(0,1fr)] gap-6 py-3.5 border-b border-line last:border-b-0">
    <dt className="text-sm text-gray-500">{label}</dt>
    <dd className="text-sm font-medium text-gray-900 min-w-0">{children}</dd>
  </div>
);

const PublicVerification = () => {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchVerification = async () => {
      try {
        const res = await api.get(`/documents/verify-link/${token}`);
        setData(res.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to verify this document. The link may be invalid.');
      } finally {
        setIsLoading(false);
      }
    };
    fetchVerification();
  }, [token]);

  if (isLoading) {
    return <Frame><div className="bg-surface border border-line rounded-2xl px-8 py-20 text-center text-sm text-gray-500" role="status">Checking the document and its signatures…</div></Frame>;
  }

  if (error) {
    return (
      <Frame>
        <div className="bg-surface border border-line rounded-2xl px-6 sm:px-10 py-10">
          <Icon name="warning" className="w-9 h-9 text-red-600" />
          <h1 className="text-[28px] leading-9 font-semibold tracking-[-0.02em] text-gray-900 mt-4">This document could not be verified</h1>
          <p className="text-[15px] leading-6 text-gray-500 mt-2">{error}</p>
          <Link to="/" className="inline-block mt-6 text-sm font-medium text-brand-600 hover:text-brand-800">Go to E-Flow</Link>
        </div>
      </Frame>
    );
  }

  // Only a fully approved document with an intact chain and unchanged file is "authentic"
  const tampered = data.chain_valid === false || data.file_intact === false;
  const verdict = tampered ? 'failed' : data.status === 'Approved' ? 'verified' : 'pending';
  const VERDICTS = {
    verified: {
      band: 'bg-[#17603c]', icon: 'check',
      heading: 'This document is authentic',
      body: 'This document completed every approval step. Its approval chain is intact and the file is exactly the one that was issued.',
    },
    pending: {
      band: 'bg-[#7a4c0a]', icon: 'clock',
      heading: data.status === 'Rejected' ? 'This document was not approved' : 'Approval is still in progress',
      body: data.status === 'Rejected'
        ? 'This document was rejected during review and has not been issued.'
        : 'This document is genuine but has not completed all approval steps yet.',
    },
    failed: {
      band: 'bg-[#96291e]', icon: 'warning',
      heading: 'This document failed verification',
      body: data.chain_valid === false
        ? 'The approval records for this document do not match their signatures. They may have been altered.'
        : 'The stored file no longer matches the one that was approved.',
    },
  };
  const v = VERDICTS[verdict];

  return (
    <Frame>
      <article className="bg-surface border border-line rounded-2xl overflow-hidden shadow-pop">
        <header className={`${v.band} text-white px-6 sm:px-10 py-9`}>
          <span className="w-11 h-11 rounded-full border-2 border-white/80 flex items-center justify-center"><Icon name={v.icon} className="w-6 h-6" strokeWidth={2} /></span>
          <h1 className="text-[28px] leading-9 font-semibold tracking-[-0.02em] mt-5">{v.heading}</h1>
          <p className="text-[15px] leading-6 text-white/85 mt-2 max-w-[52ch] text-pretty">{v.body}</p>
        </header>

        <div className="px-6 sm:px-10 py-8">
          <dl>
            <Row label="Document">{data.title}</Row>
            <Row label="Status">{data.status === 'Pending' ? 'In review' : data.status}</Row>
            <Row label="Submitted">{formatDate(data.submission_date)}</Row>
            <Row label="Final approval">{data.final_approval_date ? formatDate(data.final_approval_date) : 'Not yet'}</Row>
            {data.purpose && <Row label="Link issued for">{data.purpose}</Row>}
          </dl>

          <h2 className="text-base font-semibold text-gray-900 mt-9 mb-4">Approvals</h2>
          {data.approvals.length === 0 ? <p className="text-sm text-gray-500">No approvals recorded yet.</p> : (
            <ol>
              {data.approvals.map((app, idx) => (
                <li key={idx} className="relative flex gap-4 pb-5 last:pb-0">
                  {idx < data.approvals.length - 1 && <span className="absolute left-[11px] top-7 bottom-1 w-px bg-gray-300" aria-hidden="true" />}
                  <span className={`w-[23px] h-[23px] rounded-full flex items-center justify-center shrink-0 ${app.status === 'Approved' ? 'bg-green-100 text-green-700' : app.status === 'Rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                    <Icon name={app.status === 'Approved' ? 'check' : app.status === 'Rejected' ? 'close' : 'clock'} className="w-3.5 h-3.5" strokeWidth={2.5} />
                  </span>
                  <span className="min-w-0 flex-1 sm:flex justify-between gap-4">
                    <span className="block text-sm font-medium text-gray-900">{app.role} <span className="font-normal text-gray-500">{String(app.status).toLowerCase()}</span></span>
                    <span className="block text-sm text-gray-500 tabular-nums">{formatDateTime(app.timestamp)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}

          <h2 className="text-base font-semibold text-gray-900 mt-9">Digital fingerprint</h2>
          <p className="text-sm text-gray-500 mt-1 text-pretty">Changing even one character of the file would produce a completely different code.</p>
          <p className="text-[13px] leading-6 font-mono text-gray-700 break-all bg-gray-50 border border-line rounded-lg px-4 py-3 mt-3">{data.document_hash || 'Not available'}</p>

          <a href={`${api.defaults.baseURL}/documents/verify-link/${token}/download`} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 h-11 px-5 mt-7 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors">
            <Icon name="download" className="w-[18px] h-[18px]" /> Download the verified document
          </a>
        </div>
      </article>
    </Frame>
  );
};

export default PublicVerification;
