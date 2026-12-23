import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function setup(t) {
    const request = await startApp(t);
    const client = (await request("POST", "/api/clients", { name: "Rae Client", phone: "555-1234" })).body;
    const staff = (await request("POST", "/api/staff", { name: "Kai Stylist", title: "Stylist" })).body;
    async function service(name, priceCents) {
        return (await request("POST", "/api/services", { name, minutes: 30, priceCents })).body;
    }
    async function booking(serviceId, date, start) {
        return (await request("POST", "/api/bookings", {
            clientId: client.id, staffId: staff.id, serviceId, date, start,
        })).body;
    }
    async function paid(serviceId, date, start, tipCents = 0) {
        const created = await booking(serviceId, date, start);
        await request("POST", `/api/bookings/${created.id}/payment`, { method: "card", tipCents });
        return created;
    }
    return { request, service, booking, paid };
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
