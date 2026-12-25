import { appName, tagline } from "../app-info.js";

export default function Home({ menu }) {
    return (
        <section>
            <div className="hero">
                <h1>{appName}</h1>
                <p>{tagline}</p>
            </div>
            {menu.length === 0 ? <p className="empty">No pages yet</p> : <p>Choose a page from the menu</p>}
            <h2>Open your salon in three steps</h2>{" "}
            <ol className="steps">
                <li><span className="step-number" aria-hidden="true">1</span>{" "}<strong>Write down what you offer</strong>{" "}Each service has a price and a length in minutes.</li>{" "}
                <li><span className="step-number" aria-hidden="true">2</span>{" "}<strong>Add the people who work here</strong>{" "}Say when each of them starts and stops.</li>{" "}
                <li><span className="step-number" aria-hidden="true">3</span>{" "}<strong>Take the first appointment</strong>{" "}Pick a client, a person and a free time.</li>
            </ol>
        </section>
    );
}
