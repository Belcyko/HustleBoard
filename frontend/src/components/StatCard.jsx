import {amountText} from '../utils/finance';

export default function StatCard({title, cents, icon, color, note}) {
    return (
        <div className={`summary-card hb-stat ${color}-card`}>
            <div className="hb-stat-heading">
                <p>{title}</p>
                <span className="card-icon"><i className={`bi ${icon}`} aria-hidden="true"/></span>
            </div>
            <h2>{cents == null ? '—' : <><span className="hb-currency">KSh</span> {amountText(cents)}</>}</h2>
            <small>{note}</small>
        </div>
    );
}
