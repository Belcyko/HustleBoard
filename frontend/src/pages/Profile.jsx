
import { useEffect, useState } from 'react';
import { getProfile, updateProfile } from '../services/api';

function Profile({onUpdated}) {
    const [profile, setProfile] = useState({
        username: '',
        email: '',
        first_name: '',
        last_name: '',
        date_joined: '',
    });

    const [image,setImage] = useState(null);
    const [removePhoto,setRemovePhoto] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        async function loadProfile() {
            try {
                const data = await getProfile();
                setProfile(data);
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        }

        loadProfile();
    }, []);

    function handleChange(e) {
        setProfile({
            ...profile,
            [e.target.name]: e.target.value,
        });
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setSaving(true);
        setMessage('');
        setError('');

        try {
            const data = new FormData();
            for (const key of ['email','first_name','last_name']) data.append(key, profile[key] || '');
            if (image) data.append('image', image);
            if (removePhoto) data.append('remove_photo','true');
            const updated = await updateProfile(data);
            setImage(null); setRemovePhoto(false);

            setProfile(updated);
            onUpdated?.(updated);
            setMessage('Your profile has been updated successfully.');
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    if (loading) {
        return <div className="page-content">Loading profile...</div>;
    }

    return (
        <div className="page-content">
            <div className="page-heading mb-4">
                <h2>My Profile</h2>
                <p className="text-muted">
                    Manage your personal information and account details.
                </p>
            </div>

            {message && (
                <div className="alert alert-success">{message}</div>
            )}

            {error && (
                <div className="alert alert-danger">{error}</div>
            )}

            <div className="card border-0 shadow-sm profile-card">
                <div className="card-body p-4">
                    <div className="d-flex align-items-center gap-3 mb-4">
                        <div className="profile-avatar">
                            {profile.photo && !removePhoto ? <img className="avatar-photo" src={profile.photo} alt="Profile"/> : (profile.first_name || profile.username)
                                .charAt(0)
                                .toUpperCase()}
                        </div>

                        <div>
                            <h5 className="mb-1">
                                {profile.first_name || profile.last_name
                                    ? `${profile.first_name} ${profile.last_name}`.trim()
                                    : profile.username}
                            </h5>
                            <span className="text-muted">
                                HustleBoard Member
                            </span>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <label className="form-label">Profile picture (JPEG, PNG or WebP, up to 5 MB)</label>
                        <input key={profile.photo || 'empty'} type="file" accept="image/jpeg,image/png,image/webp" className="form-control mb-2" onChange={e=>{setImage(e.target.files[0] || null);setRemovePhoto(false)}}/>
                        <button type="button" className="btn btn-outline-secondary mb-3" onClick={()=>{setRemovePhoto(true);setImage(null)}}>Remove picture on save</button>
                        <div className="row">
                            <div className="col-md-6 mb-3">
                                <label className="form-label">Username</label>
                                <input
                                    className="form-control"
                                    value={profile.username}
                                    disabled
                                />
                            </div>

                            <div className="col-md-6 mb-3">
                                <label className="form-label">Email</label>
                                <input
                                    className="form-control"
                                    type="email"
                                    name="email"
                                    value={profile.email || ''}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="col-md-6 mb-3">
                                <label className="form-label">First name</label>
                                <input
                                    className="form-control"
                                    name="first_name"
                                    value={profile.first_name || ''}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="col-md-6 mb-3">
                                <label className="form-label">Last name</label>
                                <input
                                    className="form-control"
                                    name="last_name"
                                    value={profile.last_name || ''}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="col-md-6 mb-3">
                                <label className="form-label">Member since</label>
                                <input
                                    className="form-control"
                                    value={
                                        profile.date_joined
                                            ? new Date(profile.date_joined).toLocaleDateString()
                                            : ''
                                    }
                                    disabled
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="btn btn-success mt-2"
                            disabled={saving}
                        >
                            {saving ? 'Saving...' : 'Save Changes'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}

export default Profile;
