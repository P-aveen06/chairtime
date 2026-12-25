import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function setup(t) {
    const request = await startApp(t);
    const client = (await request("POST", "/api/clients", { name: "Rae Client", phone: "555-1234" })).body;
    const staff = (await request("POST", "/api/staff", { name: "Kai Stylist", title: "Stylist" })).body;
    async function createStaff(name) {
        return (await request("POST", "/api/staff", { name, title: "Stylist" })).body;
    }
    async function service(name, priceCents, minutes = 30) {
        return (await request("POST", "/api/services", { name, minutes, priceCents })).body;
    }
    async function booking(serviceId, date, start, staffId = staff.id) {
        return (await request("POST", "/api/bookings", {
            clientId: client.id, staffId, serviceId, date, start,
        })).body;
    }
    async function paid(serviceId, date, start, tipCents = 0) {
        const created = await booking(serviceId, date, start);
        await request("POST", `/api/bookings/${created.id}/payment`, { method: "card", tipCents });
        return created;
    }
    return { request, service, booking, paid, createStaff };
}

test("service income includes range endpoints, excludes outside dates and tips, and aggregates by service", async (t) => {
    const { request, service, paid } = await setup(t);
    const trim = await service("Boundary Trim", 3000);
    const first = await paid(trim.id, "2027-01-01", "09:00", 700);
    const last = await paid(trim.id, "2027-01-31", "10:00", 500);
    await paid(trim.id, "2027-02-01", "11:00");
    const report = await request("GET", "/api/reports/services?from=2027-01-01&to=2027-01-31");
    assert.equal(report.status, 200);
    assert.deepEqual(report.body, [{ serviceId: trim.id, name: "Boundary Trim", count: 2, priceCents: 6000 }]);
    assert.equal(first.serviceId, trim.id);
    assert.equal(last.serviceId, trim.id);
});

test("orders by service price descending and then name", async (t) => {
    const { request, service, paid } = await setup(t);
    const top = await service("Top Style", 7500);
    const aster = await service("Aster Haircut", 3000);
    const zinnia = await service("Zinnia Haircut", 3000);
    await paid(top.id, "2027-01-05", "09:00");
    await paid(aster.id, "2027-01-05", "10:00");
    await paid(zinnia.id, "2027-01-05", "11:00");
    await paid(zinnia.id, "2027-01-05", "12:00");
    const report = await request("GET", "/api/reports/services?from=2027-01-01&to=2027-01-31");
    assert.deepEqual(report.body, [
        { serviceId: top.id, name: "Top Style", count: 1, priceCents: 7500 },
        { serviceId: aster.id, name: "Aster Haircut", count: 1, priceCents: 3000 },
        { serviceId: zinnia.id, name: "Zinnia Haircut", count: 2, priceCents: 6000 },
    ]);
});

test("ignores unpaid bookings and returns an empty array with no paid bookings", async (t) => {
    const { request, service, paid, booking } = await setup(t);
    const item = await service("Paid Mix", 3000);
    await paid(item.id, "2027-01-10", "09:00");
    await booking(item.id, "2027-01-11", "10:00");
    await booking(item.id, "2027-02-10", "11:00");
    assert.deepEqual((await request("GET", "/api/reports/services?from=2027-01-01&to=2027-01-31")).body,
        [{ serviceId: item.id, name: "Paid Mix", count: 1, priceCents: 3000 }]);
    assert.deepEqual((await request("GET", "/api/reports/services?from=2027-02-01&to=2027-02-28")).body, []);
});

test("staff report includes date boundaries and counts cancelled visits without booking their minutes", async (t) => {
    const { request, service, booking, createStaff } = await setup(t);
    const mina = await createStaff("Mina Dorsey");
    const ari = await createStaff("Ari Patel");
    const zora = await createStaff("Zora Quinn");
    const short = await service("Short Visit", 2200, 45);
    const long = await service("Long Visit", 4000, 90);
    await booking(long.id, "2027-01-01", "09:00", mina.id);
    await booking(short.id, "2027-01-31", "09:00", ari.id);
    await booking(short.id, "2026-12-31", "09:00", mina.id);
    await booking(long.id, "2027-02-01", "09:00", mina.id);
    await booking(short.id, "2027-01-15", "09:00", zora.id);
    const cancelled = await booking(short.id, "2027-01-16", "09:00", zora.id);
    await request("POST", `/api/bookings/${cancelled.id}/cancel`);

    const report = await request("GET", "/api/reports/staff?from=2027-01-01&to=2027-01-31");
    assert.equal(report.status, 200);
    assert.deepEqual(report.body, [
        { staffId: mina.id, name: "Mina Dorsey", bookedCount: 1, cancelledCount: 0, bookedMinutes: 90 },
        { staffId: ari.id, name: "Ari Patel", bookedCount: 1, cancelledCount: 0, bookedMinutes: 45 },
        { staffId: zora.id, name: "Zora Quinn", bookedCount: 1, cancelledCount: 1, bookedMinutes: 45 },
    ]);
    assert.deepEqual((await request("GET", "/api/reports/staff?from=2028-01-01&to=2028-01-31")).body, []);
});

test("staff report orders ties by name and validates both date bounds", async (t) => {
    const { request, service, booking, createStaff } = await setup(t);
    const aster = await createStaff("Aster Staff");
    const zinnia = await createStaff("Zinnia Staff");
    const item = await service("Visit", 1000, 45);
    await booking(item.id, "2027-02-01", "09:00", zinnia.id);
    await booking(item.id, "2027-02-01", "10:00", aster.id);
    assert.deepEqual((await request("GET", "/api/reports/staff?from=2027-02-01&to=2027-02-01")).body.map(({ name }) => name), ["Aster Staff", "Zinnia Staff"]);
    for (const path of [
        "/api/reports/staff?to=2027-01-31",
        "/api/reports/staff?from=2027-01-01",
        "/api/reports/staff?from=bad&to=2027-03-01",
        "/api/reports/staff?from=2027-02-01&to=bad",
        "/api/reports/staff?from=2027-02-30&to=2027-03-01",
    ]) {
        assert.equal((await request("GET", path)).status, 400);
    }
    assert.deepEqual(await request("GET", "/api/reports/staff?from=2027-02-02&to=2027-02-01"), {
        status: 400, body: { error: "from must not be after to" },
    });
});

test("validates required, real, and ordered report dates", async (t) => {
    const { request } = await setup(t);
    assert.deepEqual(await request("GET", "/api/reports/services?to=2027-01-31"), {
        status: 400, body: { error: "from is required" },
    });
    for (const path of [
        "/api/reports/services?from=2027-02-30&to=2027-03-01",
        "/api/reports/services?from=bad&to=2027-03-01",
        "/api/reports/services?from=2027-02-01",
    ]) {
        const result = await request("GET", path);
        assert.equal(result.status, 400);
        assert.ok(result.body.error);
    }
    assert.deepEqual(await request("GET", "/api/reports/services?from=2027-02-02&to=2027-02-01"), {
        status: 400, body: { error: "from must not be after to" },
    });
    assert.deepEqual(await request("GET", "/api/reports/services?from=2027-02-01&to=2027-02-02"), { status: 200, body: [] });
});
