import { BrowserRouter, Route, Routes } from "react-router";
import SideMenu from "./components/SideMenu.jsx";
import { appName } from "./app-info.js";
import Home from "./pages/Home.jsx";
import NotFound from "./pages/NotFound.jsx";

const featureModules = Object.values(import.meta.glob("./modules/*/index.jsx", { eager: true, import: "default" }));

export default function App({ modules = featureModules }) {
    const menu = modules
        .filter((featureModule) => featureModule.menu)
        .map((featureModule) => featureModule.menu)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const routes = modules.flatMap((featureModule) => featureModule.routes);

    return (
        <BrowserRouter>
            <title>{appName}</title>
            <div className="app">
                <SideMenu menu={menu} />
                <main>
                    <Routes>
                        <Route path="/" element={<Home menu={menu} />} />
                        {routes.map((route) => (
                            <Route key={route.path} path={route.path} element={route.element} />
                        ))}
                        <Route path="*" element={<NotFound />} />
                    </Routes>
                </main>
            </div>
        </BrowserRouter>
    );
}
