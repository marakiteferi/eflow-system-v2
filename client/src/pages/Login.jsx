import { useState, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { SERVER_URL } from '../api';
import { AuthContext } from '../context/AuthContext';
import AuthLayout from '../components/AuthLayout';
import { Button, Notice } from '../components/ui';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  
  // Extract the login function from our global state
  const { login } = useContext(AuthContext);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await axios.post(`${SERVER_URL}/api/auth/login`, {
        email,
        password,
      });

      // Pass the user data and token to the global context instead of just localStorage
      login(response.data.user, response.data.token, response.data.fileToken);

      // Now redirect to the dashboard
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to login. Please try again.');
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Sign in" subtitle="Use your university email to continue.">
      <form className="space-y-5" onSubmit={handleLogin}>
        {error && <Notice type="error">{error}</Notice>}
        <div>
          <label htmlFor="email-address" className="block text-sm font-medium text-gray-800 mb-1.5">Email address</label>
          <input
            id="email-address" name="email" type="email" autoComplete="email" required
            className="field !h-11" placeholder="you@university.edu"
            value={email} onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="password" className="block text-sm font-medium text-gray-800">Password</label>
            <Link to="/forgot-password" className="text-[13px] font-medium text-brand-600 hover:text-brand-800 transition-colors">Forgot password?</Link>
          </div>
          <input
            id="password" name="password" type="password" autoComplete="current-password" required
            className="field !h-11"
            value={password} onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={loading} className="w-full !h-11">{loading ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </AuthLayout>
  );
};

export default Login;
