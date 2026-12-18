"""Software-only acceptance test of the button-unit protocol and the teacher dashboard at phone size.
It simulates units over HTTP; it does not connect or verify physical ESP32 units.
Run: lovable auth preview-sign-in --json --test-account, then python3 src/test/hardware_e2e.py.
Requires no active class for the shared test account. Private downloads and screenshots stay under /tmp.
"""
import asyncio
import json
import uuid
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context

BASE = "http://localhost:8080"
OUT = Path("/tmp/browser/hardware")
OUT.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=20_000)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        teacher = await signed_in_context(browser, viewport={"width": 478, "height": 1063})
        page = await teacher.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        devices = []

        def headers(i, token=None):
            return {"Authorization": "Bearer " + (token or devices[i]["device_token"])}

        async def state(i, token=None):
            r = await page.request.get(
                f"{BASE}/api/public/hardware-state?device_id={devices[i]['device_id']}",
                headers=headers(i, token),
            )
            return r.status, (await r.json() if r.status == 200 else None)

        async def wait_state(i, ready, what):
            for _ in range(60):
                status, s = await state(i)
                assert status == 200, status
                if ready(s):
                    return s
                await asyncio.sleep(0.3)
            raise AssertionError(f"unit {i} never reached: {what}; last state {s}")

        async def press(i, colour, target, event=None, token=None):
            r = await page.request.post(
                f"{BASE}/api/public/hardware",
                headers=headers(i, token),
                data={
                    "device_id": devices[i]["device_id"],
                    "event_id": event or str(uuid.uuid4()),
                    "colour": colour,
                    "session_id": target["session_id"],
                    "round_id": target["round_id"],
                    "question_id": target["question_id"],
                },
            )
            body = await r.json()
            return r.status, body.get("error"), body.get("duplicate")

        async def shot(name):
            await page.screenshot(path=str(OUT / f"{name}.png"))

        async def start_class(title):
            await page.get_by_role("button", name="CLASS STARTED", exact=True).click()
            await page.get_by_placeholder("e.g. Computer Science · Period 3").fill(title)
            await page.get_by_role("button", name="Start class", exact=True).click()
            await expect(page.locator(".session-band").get_by_text(title, exact=True)).to_be_visible()

        async def end_class():
            await page.get_by_role("button", name="END PERIOD", exact=True).click()
            await page.get_by_role("button", name="End period & save summary").click()
            await expect(page.get_by_text("Period summary saved.")).to_be_visible()

        async def set_theme(name):
            await page.get_by_role("button", name="Choose theme").click()
            menu = page.get_by_role("dialog", name="Dashboard themes")
            await expect(menu).to_have_css("opacity", "1")
            await menu.get_by_role("button", name=name).click()
            await page.keyboard.press("Escape")
            await expect(menu).to_have_count(0)

        async def ask(question):
            await page.get_by_role("button", name="New question", exact=True).click()
            dialog = page.locator(".modal")
            await dialog.locator("textarea").fill(question)
            for i, value in enumerate(["Red", "Yellow", "Green", "Blue"]):
                await dialog.locator("input").nth(i).fill(value)
            await dialog.locator("select").select_option("1")
            await dialog.get_by_role("button", name="Create question", exact=True).click()
            await expect(dialog).to_have_count(0)

        try:
            await page.goto(BASE + "/", wait_until="domcontentloaded")
            await expect(page.get_by_role("button", name="Sign out", exact=True)).to_be_visible()
            await expect(page.get_by_role("button", name="CLASS STARTED", exact=True)).to_be_enabled()

            run = uuid.uuid4().hex[:8]
            for i in range(3):
                await page.get_by_role("button", name="Button units", exact=True).click()
                dialog = page.locator(".modal")
                await dialog.get_by_placeholder("ESP32-001").fill(f"SOFTWARE-TEST-{run}-{i}")
                await dialog.get_by_role("button", name="Assign unit", exact=True).click()
                save = dialog.get_by_role("button", name="Save private configuration")
                await expect(save).to_be_visible()
                async with page.expect_download() as d:
                    await save.click()
                file = OUT / f"private-unit-{i}.json"
                await (await d.value).save_as(str(file))
                devices.append(json.loads(file.read_text()))
                file.unlink()
                await page.get_by_role("button", name="Close dialog").click()
            print("ok: three simulated units assigned; no physical hardware used")

            status, _ = await state(0, token="wrong")
            assert status == 401, status
            nowhere = {"session_id": str(uuid.uuid4()), "round_id": str(uuid.uuid4()), "question_id": None}
            assert (await press(0, "green", nowhere, token="wrong"))[0] == 401
            _, idle = await state(0)
            assert idle["led"] == "red" and idle["session_id"] is None and not idle["accepting"], idle
            print("ok: wrong token rejected with 401; idle unit is red with no class")

            title_a = f"Protocol check A {run}"
            await start_class(title_a)
            s = await wait_state(0, lambda s: s["session_id"], "class started")
            session_a = s["session_id"]
            assert s["led"] == "red" and s["round_id"] is None and s["question_id"] is None, s

            # Understanding round 1
            await page.get_by_role("button", name="UNDERSTOOD?", exact=True).click()
            r1 = await wait_state(0, lambda s: s["accepting"], "round 1 open")
            assert r1["led"] == "yellow" and r1["mode"] == "understanding" and r1["round_id"], r1
            await shot("1_round_open")
            event = str(uuid.uuid4())
            assert await press(0, "green", r1, event) == (200, None, False)
            mine = (await state(0))[1]
            assert mine["led"] == "green" and mine["submitted"] and not mine["accepting"], mine
            assert (await press(0, "red", r1))[:2] == (409, "Already answered")
            assert await press(0, "green", r1, event) == (200, None, True)
            assert (await press(0, "red", r1, event))[:2] == (409, "Event conflict")
            both = await asyncio.gather(press(1, "blue", r1), press(1, "blue", r1))
            assert sorted(b[0] for b in both) == [200, 409], both
            assert (await press(2, "yellow", r1))[0] == 200
            old = await page.request.post(
                f"{BASE}/api/public/hardware",
                headers=headers(0),
                data={"device_id": devices[0]["device_id"], "event_id": str(uuid.uuid4()), "colour": "green"},
            )
            assert old.status == 400, old.status
            await expect(page.locator(".metric").nth(0).locator(".metric-value")).to_have_text("3")
            await expect(page.locator(".metric").nth(1).locator(".metric-value")).to_have_text("3")
            print("ok: round 1 — one answer per unit, retry deduplicated, reused event ID and old 3-field body rejected, simultaneous presses counted once")

            await wait_state(0, lambda s: s["led"] == "red", "round 1 closed")
            assert (await press(0, "red", r1))[:2] == (409, "Answering is closed")
            await expect(page.get_by_text("report on screen")).to_be_visible()
            counts = page.locator(".feedback-count")
            for i, n in enumerate(["0", "1", "1", "1"]):
                await expect(counts.nth(i)).to_have_text(n)
            await shot("2_report_countdown")
            await page.get_by_role("button", name="Dismiss now", exact=True).click()
            await expect(page.get_by_text("kept for this period · board cleared")).to_be_visible()
            for i in range(4):
                await expect(counts.nth(i)).to_have_text("0")
            await page.get_by_role("button", name="Rounds this period").click()
            await expect(page.locator(".round-row")).to_have_count(1)
            await page.locator(".dashboard-columns > .panel").screenshot(path=str(OUT / "3_dismissed_history.png"))
            print("ok: report counted down, Dismiss now cleared the board, round 1 stayed in the period list")

            # Understanding round 2: a round 1 press must not land here
            await page.get_by_role("button", name="UNDERSTOOD?", exact=True).click()
            r2 = await wait_state(0, lambda s: s["accepting"], "round 2 open")
            assert r2["round_id"] != r1["round_id"] and r2["session_id"] == session_a, r2
            status, error, _ = await press(0, "red", r1)
            assert status == 409 and error in ("Answering is closed", "Stale target"), (status, error)
            assert not (await state(0))[1]["submitted"]
            assert (await press(0, "red", r2))[0] == 200
            await wait_state(0, lambda s: s["led"] == "red", "round 2 closed")
            await expect(page.get_by_text("report on screen")).to_be_visible()
            await expect(counts.nth(0)).to_have_text("1")
            await expect(counts.nth(2)).to_have_text("0")
            for theme, name in [("compiler", "Compiler Dark"), ("monochrome", "Monochrome Signal"), ("paper", "Signal Paper")]:
                await set_theme(name)
                await shot(f"4_theme_{theme}")
            await page.get_by_role("button", name="Choose theme").click()
            await expect(page.get_by_role("dialog", name="Dashboard themes")).to_have_css("opacity", "1")
            await shot("5_theme_menu")
            await page.keyboard.press("Escape")
            print("ok: a round 1 press was refused during round 2 and did not count there")

            await page.reload(wait_until="domcontentloaded")
            await page.get_by_role("button", name="Rounds this period").click()
            await expect(page.locator(".round-row")).to_have_count(2)
            print("ok: both rounds survived a page reload")

            # Quiz
            await wait_state(0, lambda s: s["ms_left"] == 0, "round 2 fully closed")
            await page.get_by_role("button", name="Quiz mode", exact=True).click()
            await ask("Which physical button means Option B?")
            q0 = await wait_state(0, lambda s: s["question_id"], "question 1 drafted")
            assert q0["led"] == "red" and not q0["accepting"], q0
            assert (await press(0, "yellow", q0))[:2] == (409, "Answering is closed")
            await page.get_by_role("button", name="ANSWER NOW", exact=True).click()
            q1 = await wait_state(0, lambda s: s["accepting"], "question 1 open")
            assert q1["led"] == "yellow" and q1["mode"] == "quiz" and q1["round_id"] is None, q1
            assert (await press(0, "yellow", q1))[0] == 200
            assert (await press(0, "red", q1))[:2] == (409, "Already answered")
            assert (await press(1, "green", q1))[0] == 200
            assert (await state(0))[1]["led"] == "green"
            await page.get_by_role("button", name="STOP ANSWERING", exact=True).click()
            await expect(page.get_by_role("button", name="Reveal correct answer")).to_be_visible()
            assert (await press(2, "yellow", q1))[:2] == (409, "Answering is closed")
            await expect(page.get_by_text("Unanswered (NULL): 1", exact=False)).to_be_visible()
            await page.get_by_role("button", name="Reveal correct answer").click()
            right = await wait_state(0, lambda s: s["phase"] == "revealed", "question 1 revealed")
            assert right["led"] == "blink" and 0 < right["blink_ms_left"] <= 3000, right
            assert right["reveal_result"] == "correct", right
            wrong, silent = (await state(1))[1], (await state(2))[1]
            assert wrong["led"] == "red" and wrong["blink_ms_left"] == 0, wrong
            assert silent["led"] == "red" and silent["blink_ms_left"] == 0, silent
            await wait_state(0, lambda s: s["led"] == "red" and s["blink_ms_left"] == 0, "blink ended")
            await page.locator(".dashboard-columns > .panel").screenshot(path=str(OUT / "6_quiz_revealed.png"))
            print("ok: quiz — one answer per unit, closed question refused, correct unit blinked then returned to red, wrong and silent units stayed red")

            await ask("Second question")
            await page.get_by_role("button", name="ANSWER NOW", exact=True).click()
            q2 = await wait_state(1, lambda s: s["accepting"], "question 2 open")
            assert q2["question_id"] != q1["question_id"], q2
            status, error, _ = await press(2, "yellow", q1)
            assert status == 409 and error in ("Answering is closed", "Stale target"), (status, error)
            assert not (await state(2))[1]["submitted"]
            await page.get_by_role("button", name="STOP ANSWERING", exact=True).click()
            await page.get_by_role("button", name="Reveal correct answer").click()
            await wait_state(0, lambda s: s["phase"] == "revealed", "question 2 revealed")
            print("ok: a question 1 answer was refused during question 2")

            await page.get_by_role("button", name="END PERIOD", exact=True).click()
            await expect(page.locator(".modal")).to_be_visible()
            await shot("7_end_period")
            await page.get_by_role("button", name="End period & save summary").click()
            await expect(page.get_by_text("Period summary saved.")).to_be_visible()
            status, error, _ = await press(2, "yellow", q2)
            assert status == 409, (status, error)
            title_b = f"Protocol check B {run}"
            await start_class(title_b)
            sb = await wait_state(0, lambda s: s["session_id"] and s["session_id"] != session_a, "class B started")
            status, error, _ = await press(0, "green", r1)
            assert status == 409, (status, error)
            status, error, _ = await press(0, "green", {**r1, "session_id": sb["session_id"]})
            assert (status, error) == (409, "Stale target"), (status, error)
            await expect(page.locator(".metric").nth(1).locator(".metric-value")).to_have_text("0")
            await end_class()
            print("ok: presses made for class A were refused after it ended and during class B")

            await page.get_by_role("button", name="Session reports").click()
            row = page.locator(".report-row").filter(has_text=title_a)
            await expect(row).to_have_count(1)
            await row.get_by_role("button", name=title_a).click()
            modal = page.locator(".modal")
            await expect(modal.locator(".round-row")).to_have_count(2)
            await shot("8_saved_report")
            async with page.expect_download() as d:
                await modal.get_by_role("button", name="Download PDF").click()
            await (await d.value).save_as(str(OUT / "report.pdf"))
            assert not await page.evaluate("document.documentElement.scrollWidth > innerWidth")
            assert not errors, errors
            print("ok: END PERIOD saved one summary with both rounds; PDF downloaded; no sideways scrolling or page errors")
        except Exception:
            print("FAILED at", page.url)
            print(await page.locator("body").aria_snapshot())
            await shot("failure")
            raise
        await browser.close()


asyncio.run(main())
