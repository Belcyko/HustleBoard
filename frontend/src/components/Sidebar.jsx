export default function Sidebar({pages,activePage,navigate,onLogout}) { return (<aside className="sidebar">
    <h2 className="brand">HustleBoard</h2>

    <p className="menu-label">MENU</p>

    <nav className="sidebar-navigation">
        {pages.map(page => (
            <button
                key={page.name}
                type="button"
                className={`nav-link ${
                    activePage === page.name ? 'active' : ''
                }`}
                onClick={() => navigate(`/${page.name.toLowerCase()}`)}
            >
                <i className={`bi ${page.icon}`}></i>
                <span>{page.name}</span>
            </button>
        ))}
    </nav>

    <div className="sidebar-footer">
        <p>Personal Finance Manager</p>
        <small>Manage your money smarter.</small>
    </div>
<button className="btn btn-outline-light mt-3" onClick={onLogout}>Logout</button></aside>); }