import { NavLink } from "react-router";
import { appName } from "../app-info.js";
import { brandPicture, groupMenu } from "../menu-groups.js";
import ColorSwitch from "./ColorSwitch.jsx";

function Picture({ path }) {
    return <svg className="menu-picture" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>;
}

export default function SideMenu({ menu }) {
    return (
        <header className="site-header">
            <a className="brand" href="/">
                <Picture path={brandPicture} />
                {appName}
            </a>
            <nav aria-label="Main">
                {groupMenu(menu).map((group) => (
                    <div className="menu-group" key={group.title ?? "home"}>
                        {group.title && <p className="menu-title">{group.title}</p>}
                        {group.entries.map((entry) => (
                            <NavLink key={entry.to} to={entry.to}>
                                <Picture path={entry.picture} />
                                {entry.label}
                            </NavLink>
                        ))}
                    </div>
                ))}
            </nav>
            <ColorSwitch />
        </header>
    );
}
