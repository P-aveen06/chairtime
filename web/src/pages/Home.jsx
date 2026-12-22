import { appName, tagline } from "../app-info.js";

export default function Home({ menu }) {
    return (
        <section>
            <h1>{appName}</h1>
            <p>{tagline}</p>
            {menu.length === 0 ? <p className="empty">No pages yet</p> : <p>Choose a page from the menu</p>}
        </section>
    );
}
