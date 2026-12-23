const paths = {
    home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    calendar: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M8 3v4M16 3v4",
    board: "M3 4h5v16H3zM10 4h5v11h-5zM17 4h4v7h-4z",
    plus: "M12 5v14M5 12h14",
    clock: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 7v5l3.5 2",
    list: "M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5",
    people: "M5.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.8 3.5 2.8 3.5 5.5",
    bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
    gift: "M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9S10 3 7.5 4.5 9 9 12 9zM12 9s2-6 4.5-4.5S15 9 12 9z",
    heart: "M12 20l-8-8a5 5 0 0 1 8-6 5 5 0 0 1 8 6z",
    drop: "M12 3s7 7 7 11.5a7 7 0 0 1-14 0C5 10 12 3 12 3z",
    star: "M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z",
    scissors: "M3 6a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M3 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M8.5 8l12 10M8.5 16l12-10",
    person: "M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7",
    back: "M9 5L4 10l5 5M4 10h11a5 5 0 0 1 0 10h-3",
    box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
    cash: "M2 6h20v12H2zM9.2 12a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0",
    chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    disk: "M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-6h8v6",
    dot: "M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
};

export const brandPicture = paths.scissors;
export const pictures = paths;

const definitions = [
    { title: null, pages: { "/today": "home" } },
    { title: "Appointments", pages: { "/calendar": "calendar", "/week": "board", "/bookings": "calendar", "/book": "plus", "/open-slots": "clock", "/waiting-list": "list" } },
    { title: "People", pages: { "/clients": "people", "/reminders": "bell", "/packages": "gift", "/loyalty": "heart", "/formulas": "drop", "/feedback": "star" } },
    { title: "Salon", pages: { "/services": "scissors", "/staff": "person", "/working-hours": "clock", "/leave": "back", "/supplies": "box" } },
    { title: "Money", pages: { "/payments": "cash", "/tips": "heart", "/commission": "chart", "/reports": "chart", "/backup": "disk" } },
];

export function groupMenu(menu) {
    const groups = [];
    for (const item of menu) {
        const definition = definitions.find((group) => Object.hasOwn(group.pages, item.to));
        const title = definition ? definition.title : "More";
        let group = groups.find((candidate) => candidate.title === title);
        if (!group) {
            group = { title, entries: [] };
            groups.push(group);
        }
        group.entries.push({ ...item, picture: paths[definition?.pages[item.to] ?? "dot"] });
    }
    return groups;
}
