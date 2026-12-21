import { useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { SERVER_URL } from '../api';
import AuthLayout from '../components/AuthLayout';
import { Button, Notice } from '../components/ui';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState(null); // 'success' | 'error'
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatus(null);
    try {
      const res = await axios.post(`${SERVER_URL}/api/auth/forgot-password`, { email });
      setStatus('success');
      setMessage(res.data.message);
    } catch (err) {
      setStatus('error');
      setMessage(err.response?.data?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Forgot your password?" subtitle="Enter your email and we'll send you a link to choose a new one.">
      {status === 'success' ? (
        <Notice type="success">
          <p className="font-medium">Check your inbox</p>
          <p className="mt-0.5">{message}</p>
          <p className="mt-1.5 text-[13px]">In development, the link is also printed in the server console.</p>
        </Notice>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {status === 'error' && <Notice type="error">{message}</Notice>}
          <div>
            <label htmlFor="reset-email" className="block text-sm font-medium text-gray-800 mb-1.5">Email address</label>
            <input
              id="reset-email" type="email" autoComplete="email" required placeholder="you@university.edu"
              value={email} onChange={(e) => setEmail(e.target.value)} className="field !h-11"
            />
          </div>
          <Button type="submit" disabled={loading} className="w-full !h-11">{loading ? 'Sending…' : 'Send reset link'}</Button>
        </form>
      )}
      <Link to="/login" className="inline-block mt-6 text-sm font-medium text-brand-600 hover:text-brand-800 transition-colors">Back to sign in</Link>
    </AuthLayout>
  );
};

export default ForgotPassword;
