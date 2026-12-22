function percentOf(value, largest) {
    return largest === 0 ? 0 : (value / largest) * 100;
}

export default function BarChart({ label, items }) {
    const largest = Math.max(0, ...items.map((item) => item.value));
    return (
        <ul className="bar-chart" aria-label={label}>
            {items.map((item) => (
                <li key={item.label}>
                    <span className="bar-label">{item.label}</span>
                    <span className="bar-track" aria-hidden="true">
                        <span className="bar-fill" style={{ width: `${percentOf(item.value, largest)}%` }} />
                    </span>
                    <span className="bar-value">{item.value}</span>
                </li>
            ))}
        </ul>
    );
}
