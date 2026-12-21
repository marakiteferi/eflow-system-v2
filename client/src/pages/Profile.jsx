import React, { useState, useEffect, useContext, useRef } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import SignatureCanvas from 'react-signature-canvas';
import { Button, Card, Field, LogoMark, Modal, Notice, PageHeader, TextButton } from '../components/ui';
import { accountType } from '../access';

const Profile = () => {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const sigCanvas = useRef({});

  const isStaffOrAdmin = user && user.role_id !== 1;

  // Account settings
  const [name] = useState(user?.name || '');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });
  const [isLoading, setIsLoading] = useState(false);

  // Signature state — loaded from DB
  const [savedSignature, setSavedSignature] = useState(null); // null = not yet fetched
  const [pendingSignature, setPendingSignature] = useState(''); // drawn but not confirmed
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Fetch profile on load (for signature_data)
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await api.get('/auth/profile');
        setSavedSignature(res.data?.signature_data || '');
        if (res.data?.email_notifications !== undefined) {
          setEmailNotifications(res.data.email_notifications);
        }
      } catch (err) {
        console.error('Failed to load profile', err);
        setSavedSignature('');
      }
    };
    fetchProfile();
  }, []);

  // Draw signature → show confirm modal
  const handleDrawSignatureConfirm = () => {
    if (!sigCanvas.current || sigCanvas.current.isEmpty()) {
      setMessage({ type: 'error', text: 'Please draw your signature first.' });
      return;
    }
    const drawn = sigCanvas.current.getCanvas().toDataURL('image/png');
    setPendingSignature(drawn);
    setShowConfirmModal(true);
  };

  // Confirm and save signature alone (separate from account settings)
  const handleConfirmSaveSignature = async () => {
    setShowConfirmModal(false);
    setIsLoading(true);
    try {
      await api.put('/auth/profile', { signatureData: pendingSignature });
      setSavedSignature(pendingSignature);
      setPendingSignature('');
      setMessage({ type: 'success', text: 'Signature registered successfully.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to save signature.' });
    } finally {
      setIsLoading(false);
    }
  };

  // Save name/password (without touching signature)
  const handleUpdate = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    if (newPassword && newPassword !== confirmPassword) {
      return setMessage({ type: 'error', text: 'New passwords do not match.' });
    }

    setIsLoading(true);
    try {
      const payload = { name, email_notifications: emailNotifications };
      if (currentPassword && newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      const res = await api.put('/auth/profile', payload);
      setMessage({ type: 'success', text: res.data.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to update profile.' });
    } finally {
      setIsLoading(false);
    }
  };

  // One settings group: what it is on the left, its controls on the right
  const section = (title, text, children) => (
    <section className="grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)] gap-x-12 gap-y-4 py-8 border-t border-line">
      <div>
        <h2 className="text-[15px] font-semibold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-500 mt-1 text-pretty">{text}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );

  return (
    <div className="min-h-screen">
      <header className="h-16 px-4 sm:px-8 border-b border-line flex items-center justify-between">
        <button onClick={() => navigate('/dashboard')} className="flex items-center gap-2.5 text-[15px] font-semibold text-gray-900"><LogoMark /> E-Flow</button>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" icon="back" onClick={() => navigate('/dashboard')}>Dashboard</Button>
          <Button variant="ghost" size="sm" onClick={logout}>Log out</Button>
        </div>
      </header>

      <main className="max-w-[880px] mx-auto px-4 sm:px-8 py-10 page-in">
        <PageHeader title="Account settings" subtitle={`${user?.email || ''}${user?.email ? ' · ' : ''}${accountType(user)}`} />
        {message.text && <Notice type={message.type} className="mb-6">{message.text}</Notice>}

        <form onSubmit={handleUpdate}>
          {section('Profile', 'Your name appears on every document you submit or sign.', (
            <Field label="Full name" hint="An administrator can change this for you.">
              <input type="text" value={name} disabled className="field" />
            </Field>
          ))}

          {section('Email', 'Choose what reaches your inbox.', (
            <label className="flex items-start justify-between gap-6 cursor-pointer">
              <span>
                <span className="block text-sm font-medium text-gray-900">Email notifications</span>
                <span className="block text-sm text-gray-500 mt-0.5">When a document is assigned to you, or yours is approved or rejected.</span>
              </span>
              <span className="relative shrink-0 mt-0.5">
                <input type="checkbox" className="sr-only peer" checked={emailNotifications} onChange={(e) => setEmailNotifications(e.target.checked)} />
                <span className="block w-10 h-6 rounded-full bg-gray-300 peer-checked:bg-accent transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 peer-focus-visible:ring-offset-2" />
                <span className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4" />
              </span>
            </label>
          ))}

          {section('Password', 'Leave these empty to keep your current password.', (
            <div className="space-y-5">
              <Field label="Current password">
                <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="field" />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Field label="New password">
                  <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="field" />
                </Field>
                <Field label="Confirm new password">
                  <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="field" />
                </Field>
              </div>
            </div>
          ))}

          <div className="flex justify-end pb-8">
            <Button type="submit" disabled={isLoading}>{isLoading ? 'Saving…' : 'Save changes'}</Button>
          </div>
        </form>

        {isStaffOrAdmin && section('Signature', 'Applied to every document you approve. Once registered, it cannot be changed.', (
          savedSignature === null ? <p className="text-sm text-gray-500">Loading…</p> : savedSignature ? (
            <>
              <div className="paper border border-line rounded-xl p-6 flex items-center justify-center">
                <img src={savedSignature} alt="Your registered signature" className="max-h-28 object-contain" />
              </div>
              <p className="text-[13px] text-gray-500 mt-3">Registered. If you need to replace it, contact your administrator.</p>
            </>
          ) : (
            <>
              <Card className="overflow-hidden">
                <div className="paper relative">
                  <SignatureCanvas penColor="black" canvasProps={{ className: 'relative w-full h-44 block', style: { cursor: 'crosshair' } }} ref={sigCanvas} />
                  <div className="absolute left-6 right-6 bottom-10 border-b border-dashed border-[#c5cdd0] pointer-events-none" aria-hidden="true" />
                </div>
              </Card>
              <div className="flex items-center justify-between gap-3 mt-3">
                <span className="text-[13px] text-gray-500">Draw with your mouse or finger. <TextButton onClick={() => sigCanvas.current.clear()}>Clear</TextButton></span>
                <Button type="button" variant="secondary" onClick={handleDrawSignatureConfirm} disabled={isLoading}>Review signature</Button>
              </div>
            </>
          )
        ))}
      </main>

      {showConfirmModal && (
        <Modal size="sm" title="Register this signature?" subtitle="It will be used on every document you approve, and it cannot be changed afterwards."
          onClose={() => { setShowConfirmModal(false); setPendingSignature(''); }}
          footer={<>
            <Button variant="secondary" onClick={() => { setShowConfirmModal(false); setPendingSignature(''); }}>Draw again</Button>
            <Button onClick={handleConfirmSaveSignature}>Register signature</Button>
          </>}>
          <div className="paper border border-line rounded-xl p-6 flex items-center justify-center">
            <img src={pendingSignature} alt="Your signature" className="max-h-28 object-contain" />
          </div>
        </Modal>
      )}
    </div>
  );
};

export default Profile;
