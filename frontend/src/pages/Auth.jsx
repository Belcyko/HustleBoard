
import { useState } from 'react';
import { loginUser, registerUser } from '../services/api';

function Auth({ onLogin, notice }) {
    const [mode, setMode] = useState('login');
    const [form, setForm] = useState({
        username: '',
        email: '',
        password: '',
    });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    function handleChange(e) {
        setForm({ ...form, [e.target.name]: e.target.value });
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            if (mode === 'register') {
                await registerUser(form);
            }

            await loginUser({
                username: form.username,
                password: form.password,
            });

            onLogin();
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-card">
                <div className="auth-brand">
                    <div className="auth-logo">H</div>
                    <h2>HustleBoard</h2>
                    <p>Your money. Your control.</p>
                </div>

                <h3>
                    {mode === 'login' ? 'Welcome back' : 'Create your account'}
                </h3>

                <p className="text-muted">
                    {mode === 'login'
                        ? 'Sign in to manage your finances.'
                        : 'Join HustleBoard and take control of your money.'}
                </p>

                {notice && !error && <div className="alert alert-info">{notice}</div>}

                {error && (
                    <div className="alert alert-danger">{error}</div>
                )}

                <form onSubmit={handleSubmit}>
                    <div className="mb-3">
                        <label className="form-label">Username</label>
                        <input
                            className="form-control"
                            name="username"
                            value={form.username}
                            onChange={handleChange}
                            required
                        />
                    </div>

                    {mode === 'register' && (
                        <div className="mb-3">
                            <label className="form-label">Email address</label>
                            <input
                                className="form-control"
                                type="email"
                                name="email"
                                value={form.email}
                                onChange={handleChange}
                                required
                            />
                        </div>
                    )}

                    <div className="mb-3">
                        <label className="form-label">Password</label>
                        <input
                            className="form-control"
                            type="password"
                            name="password"
                            value={form.password}
                            onChange={handleChange}
                            required
                            minLength="8"
                        />
                    </div>

                    <button
                        className="btn btn-success w-100"
                        type="submit"
                        disabled={loading}
                    >
                        {loading
                            ? 'Please wait...'
                            : mode === 'login'
                                ? 'Sign In'
                                : 'Create Account'}
                    </button>
                </form>

                <p className="text-center mt-4 mb-0">
                    {mode === 'login'
                        ? "Don't have an account? "
                        : 'Already have an account? '}

                    <button
                        className="btn btn-link p-0"
                        type="button"
                        onClick={() => {
                            setMode(mode === 'login' ? 'register' : 'login');
                            setError('');
                        }}
                    >
                        {mode === 'login' ? 'Register' : 'Sign in'}
                    </button>
                </p>
            </div>
        </div>
    );
}

export default Auth;
