import { Link } from "react-router";

export default function ChooseCards({ items, to, renderDetails }) {
    return (
        <ul className="choice-cards">
            {items.map((item) => (
                <li key={item.id}>
                    <Link className="choice-card" to={to(item)}>
                        <strong>{item.name}</strong>
                        {renderDetails(item)}
                    </Link>
                </li>
            ))}
        </ul>
    );
}
