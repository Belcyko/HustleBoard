const descriptions = {
    Transactions: 'Record and organize your financial activity.',
    Accounts: 'Track starting balances and money moved between accounts.',
    Statements: 'Review, export or import your recorded financial movements.',
    Analytics: 'Understand your income and spending patterns.',
    Budgets: 'Plan expenses and monitor monthly limits.',
    Loans: 'Track money lent, borrowed amounts and repayments.',
    Profile: 'Manage your personal details.',
};

export default function Topbar({activePage, profile, navigate, toggleNavigation, menuExpanded, mobile, menuButtonRef}) {
    const name = profile.first_name || profile.username || 'there';
    const fullName = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || profile.username || 'My profile';
    const initials = fullName.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    const menuLabel = mobile ? (menuExpanded ? 'Close navigation' : 'Open navigation') : (menuExpanded ? 'Collapse navigation' : 'Expand navigation');
    return (
        <header className="topbar hb-topbar">
            <div className="hb-topbar-start">
                <button ref={menuButtonRef} className="hb-menu-toggle" type="button" title={menuLabel} aria-label={menuLabel}
                    aria-controls="app-sidebar" aria-expanded={menuExpanded} onClick={toggleNavigation}>
                    <i className={`bi ${mobile ? 'bi-list' : menuExpanded ? 'bi-layout-sidebar-inset' : 'bi-layout-sidebar'}`} aria-hidden="true"/>
                </button>
                <div className="hb-page-title">
                    <h3>{activePage}</h3>
                    <p>{activePage === 'Dashboard' ? `Welcome back, ${name}.` : descriptions[activePage]}</p>
                </div>
            </div>
            <button className="hb-profile-button" onClick={() => navigate('/profile')} aria-label="My profile">
                <span className="user-avatar">{profile.photo ? <img className="avatar-photo" src={profile.photo} alt=""/> : initials}</span>
                <span className="hb-profile-name"><strong>{fullName}</strong><small>My profile</small></span>
                <i className="bi bi-chevron-right" aria-hidden="true"/>
            </button>
        </header>
    );
}
