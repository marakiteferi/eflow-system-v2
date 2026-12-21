import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import axios from 'axios';
import { SERVER_URL } from '../api';
import AuthLayout from '../components/AuthLayout';
import { Button, IconButton, Notice } from '../components/ui';

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (newPassword.length < 6) {
      return setError('Password must be at least 6 characters long.');
    }
    if (newPassword !== confirmPassword) {
      return setError('Passwords do not match.');
    }
    if (!token) {
      return setError('Invalid reset link. Please request a new one.');
    }

    setLoading(true);
    try {
      await axios.post(`${SERVER_URL}/api/auth/reset-password`, {
        token,
        newPassword,
      });
      setSuccess(true);
      // Redirect to login after 3 seconds
      setTimeout(() => navigate('/login'), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthLayout title="This link doesn't work" subtitle="It is missing its reset code. Request a new link and open the latest email.">
        <Link to="/forgot-password" className="inline-flex items-center h-11 px-4 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors">Request a new link</Link>
      </AuthLayout>
    );
  }

  const mismatch = confirmPassword && confirmPassword !== newPassword;

  return (
    <AuthLayout title="Choose a new password" subtitle="Use at least 6 characters.">
      {success ? (
        <Notice type="success">
          <p className="font-medium">Your password has been changed</p>
          <p className="mt-0.5">Taking you to sign in…</p>
        </Notice>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <Notice type="error">{error}</Notice>}
          <div>
            <label htmlFor="new-password" className="block text-sm font-medium text-gray-800 mb-1.5">New password</label>
            <div className="relative">
              <input
                id="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required
                value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="field !h-11 !pr-11"
              />
              <IconButton icon={showPassword ? 'eyeOff' : 'eye'} label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(p => !p)} className="!absolute right-1 top-1" />
            </div>
          </div>
          <div>
            <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-800 mb-1.5">Confirm password</label>
            <input
              id="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required
              value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
              className={`field !h-11 ${mismatch ? '!border-red-500' : ''}`}
            />
            {mismatch && <p className="text-[13px] text-red-700 mt-1.5">The passwords don't match yet.</p>}
          </div>
          <Button type="submit" disabled={loading} className="w-full !h-11">{loading ? 'Saving…' : 'Change password'}</Button>
        </form>
      )}
      <Link to="/login" className="inline-block mt-6 text-sm font-medium text-brand-600 hover:text-brand-800 transition-colors">Back to sign in</Link>
    </AuthLayout>
  );
};

export default ResetPassword;
