import {useEffect, useRef} from 'react';

export default function Sidebar({pages, activePage, navigate, onLogout, profile, collapsed, mobile, mobileOpen, closeNavigation}) {
    const closeRef = useRef(null);
    const sideRef = useRef(null);

    useEffect(() => {
        if (mobile && mobileOpen) closeRef.current?.focus();
    }, [mobile, mobileOpen]);

    function handleKeyDown(event) {
        if (!mobile || !mobileOpen) return;
        if (event.key === 'Escape') { event.preventDefault(); closeNavigation(); }
        if (event.key === 'Tab') {
            const buttons = [...sideRef.current.querySelectorAll('button:not([disabled])')];
            const first = buttons[0], last = buttons[buttons.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }
    }

    function goTo(page) {
        navigate('/' + page.toLowerCase());
        if (mobile) closeNavigation();
    }

    const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || profile?.username || 'My account';
    const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

    return (
        <>
            {mobile && mobileOpen && <button className="nav-scrim" aria-label="Close navigation" tabIndex={-1} onClick={closeNavigation}/>}
            <aside ref={sideRef} id="app-sidebar" className={`sidebar hb-sidebar ${collapsed && !mobile ? 'is-collapsed' : ''} ${mobileOpen ? 'is-mobile-open' : ''}`} onKeyDown={handleKeyDown}
                role={mobile && mobileOpen ? 'dialog' : undefined} aria-modal={mobile && mobileOpen ? true : undefined} aria-label="Main navigation"
                aria-hidden={mobile && !mobileOpen ? true : undefined}>
                <div className="hb-brand">
                    <div className="hb-brand-mark"><i className="bi bi-wallet2" aria-hidden="true"/></div>
                    <span className="hb-brand-name">Hustle<span>Board</span></span>
                    {mobile && mobileOpen && <button ref={closeRef} className="hb-close-nav" onClick={closeNavigation} aria-label="Close menu"><i className="bi bi-x-lg"/></button>}
                </div>

                <nav className="hb-nav" aria-label="Finance pages">
                    {pages.filter(page => page.name !== 'Profile').map(page => (
                        <button key={page.name} type="button" title={page.name} aria-label={page.name}
                            className={`hb-nav-link ${activePage === page.name ? 'active' : ''}`}
                            aria-current={activePage === page.name ? 'page' : undefined}
                            onClick={() => goTo(page.name)}>
                            <i className={`bi ${page.icon}`} aria-hidden="true"/>
                            <span className="hb-nav-label">{page.name}</span>
                        </button>
                    ))}
                </nav>

                <div className="hb-sidebar-bottom">
                    <button type="button" title="Profile" aria-label="Profile"
                        className={`hb-nav-link ${activePage === 'Profile' ? 'active' : ''}`}
                        aria-current={activePage === 'Profile' ? 'page' : undefined}
                        onClick={() => goTo('Profile')}>
                        <i className="bi bi-person-circle" aria-hidden="true"/><span className="hb-nav-label">Profile</span>
                    </button>
                    <button type="button" className="hb-nav-link hb-signout" title="Logout" aria-label="Logout" onClick={onLogout}>
                        <i className="bi bi-box-arrow-right" aria-hidden="true"/><span className="hb-nav-label">Logout</span>
                    </button>
                    <button className="hb-sidebar-account" title="Open your profile" aria-label="Open your profile" onClick={() => goTo('Profile')}>
                        <span className="hb-sidebar-avatar">{profile?.photo ? <img src={profile.photo} alt=""/> : initials}</span>
                        <span className="hb-sidebar-identity"><strong>{name}</strong><small>{profile?.username ? '@' + profile.username : 'My profile'}</small></span>
                    </button>
                </div>
            </aside>
        </>
    );
}
