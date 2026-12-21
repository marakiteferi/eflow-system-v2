import React, { useState, useEffect } from 'react';
import api from '../api';
import { Button, Field, FilePicker, Notice } from './ui';

const DocumentUpload = ({ onUploadSuccess, forcedWorkflowId }) => {
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [workflows, setWorkflows] = useState([]);
  const [selectedWorkflow, setSelectedWorkflow] = useState(forcedWorkflowId || '');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    const fetchWorkflows = async () => {
      try {
        const res = await api.get('/workflows');
        setWorkflows(res.data);
      } catch (err) {
        console.error('Failed to load workflows', err);
      }
    };
    fetchWorkflows();
  }, [forcedWorkflowId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file || !title) return setMessage({ type: 'error', text: 'Title and document are required.' });

    setIsLoading(true);
    setMessage({ type: '', text: '' });

    const formData = new FormData();
    formData.append('title', title);
    formData.append('document', file);
    if (selectedWorkflow) formData.append('workflow_id', selectedWorkflow);

    try {
      await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMessage({ type: 'success', text: 'Document submitted successfully!' });
      setTitle(''); setFile(null); 
      if (!forcedWorkflowId) setSelectedWorkflow('');
      if (onUploadSuccess) onUploadSuccess();
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data?.message || 'Error uploading document.' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {message.text && <Notice type={message.type}>{message.text}</Notice>}
      <Field label="Title">
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="field" placeholder="e.g. Transcript for a scholarship application" required />
      </Field>
      <div>
        <p className="text-sm font-medium text-gray-800 mb-1.5">Document</p>
        <FilePicker file={file} onChange={setFile} accept=".pdf,application/pdf" hint="PDF, up to 10 MB" />
      </div>
      {!forcedWorkflowId && (
        <Field label="Service">
          <select value={selectedWorkflow} onChange={(e) => setSelectedWorkflow(e.target.value)} className="field">
            <option value="">Choose a service</option>
            {workflows.map(wf => <option key={wf.id} value={wf.id}>{wf.name}</option>)}
          </select>
        </Field>
      )}
      <div className="flex justify-end pt-1 pb-1">
        <Button type="submit" disabled={isLoading}>{isLoading ? 'Submitting…' : 'Submit request'}</Button>
      </div>
    </form>
  );
};

export default DocumentUpload;
