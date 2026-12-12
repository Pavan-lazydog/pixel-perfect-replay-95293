"""Software-only protocol acceptance test; this does not connect or verify physical ESP32 units.
Run: lovable auth preview-sign-in --json --test-account, then python3 src/test/hardware_e2e.py.
Requires no active class for the shared test account. Private downloads stay under /tmp.
"""
import asyncio,json,uuid
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
OUT=Path('/tmp/browser/hardware');OUT.mkdir(parents=True,exist_ok=True)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  teacher=await signed_in_context(browser,viewport={'width':949,'height':569})
  page=await teacher.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  await page.goto('http://localhost:8080/',wait_until='domcontentloaded')
  await expect(page.get_by_role('button',name='Sign out',exact=True)).to_be_visible(timeout=20000)
  await expect(page.get_by_role('button',name='CLASS STARTED',exact=True)).to_be_enabled(timeout=20000)
  assert await page.get_by_text('Student view',exact=True).count()==0
  assert await page.get_by_text('SESSION CODE',exact=True).count()==0
  devices=[];prefix='SOFTWARE-TEST-'+uuid.uuid4().hex[:8]
  for i in range(5):
   await page.get_by_role('button',name='Button units',exact=True).click()
   dialog=page.get_by_role('dialog')
   await dialog.get_by_placeholder('ESP32-001').fill(prefix+f'-{i}')
   await dialog.get_by_role('button',name='Assign unit',exact=True).click()
   await expect(dialog.get_by_role('button',name='Save private configuration')).to_be_visible(timeout=15000)
   async with page.expect_download() as d:await dialog.get_by_role('button',name='Save private configuration').click()
   file=OUT/f'private-unit-{i}.json';await(await d.value).save_as(str(file));devices.append(json.loads(file.read_text()));file.unlink()
   await page.get_by_role('button',name='Close dialog').click()
  print('Five test device credentials provisioned; no physical hardware used')
  async def press(i,colour,event=None,token=None):
   config=devices[i]
   return await page.request.post('http://localhost:8080/api/public/hardware',data={'device_id':config['device_id'],'event_id':event or str(uuid.uuid4()),'colour':colour},headers={'Authorization':'Bearer '+(token or config['device_token'])})
  r=await press(0,'green');assert r.status==409 and (await r.json())['error']=='No active hardware class'
  r=await press(0,'green',token='wrong');assert r.status==401
  await page.get_by_role('button',name='CLASS STARTED',exact=True).click()
  await page.get_by_placeholder('e.g. Computer Science · Period 3').fill('Hardware protocol verification')
  await page.get_by_role('button',name='Start class',exact=True).click()
  await expect(page.get_by_role('dialog')).to_have_count(0,timeout=15000)
  await expect(page.locator('.session-band').get_by_text('Hardware protocol verification',exact=True)).to_be_visible()
  await page.wait_for_timeout(1500)
  responses=await asyncio.gather(*(press(i,c) for i,c in enumerate(['green','red','yellow','blue','green'])))
  assert all(r.status==200 for r in responses)
  await expect(page.locator('.metric').nth(0).locator('.metric-value')).to_have_text('5',timeout=25000)
  await expect(page.locator('.metric').nth(1).locator('.metric-value')).to_have_text('5',timeout=25000)
  event=str(uuid.uuid4());assert (await press(0,'yellow',event)).status==200
  duplicate=await press(0,'yellow',event);assert (await duplicate.json())['duplicate'] is True
  await expect(page.locator('.metric').nth(1).locator('.metric-value')).to_have_text('6',timeout=25000)
  await expect(page.locator('.metric').nth(0).locator('.metric-value')).to_have_text('5')
  print('Automatic session routing, 5 unique/6 total, live updates and retry deduplication passed')
  await page.screenshot(path=str(OUT/'teacher-live.png'))
  await page.get_by_role('button',name='Quiz mode',exact=True).click();await page.get_by_role('button',name='New question',exact=True).click()
  dialog=page.get_by_role('dialog');await dialog.locator('textarea').fill('Which physical button means Option B?')
  for i,value in enumerate(['Red','Yellow','Green','Blue']):await dialog.locator('input').nth(i).fill(value)
  await dialog.locator('select').select_option('1');await dialog.get_by_role('button',name='Create question',exact=True).click()
  await expect(page.get_by_role('dialog')).to_have_count(0,timeout=15000)
  assert (await press(0,'green')).status==409
  await page.get_by_role('button',name='ANSWER NOW',exact=True).click();await expect(page.get_by_role('button',name='STOP ANSWERING',exact=True)).to_be_visible(timeout=15000)
  responses=await asyncio.gather(*(press(i,c) for i,c in enumerate(['yellow','yellow','green','blue'])))
  assert all(r.status==200 for r in responses)
  assert (await press(0,'red')).status==200
  await expect(page.locator('.metric').nth(1).locator('.metric-value')).to_have_text('11',timeout=25000)
  await page.get_by_role('button',name='STOP ANSWERING',exact=True).click();await expect(page.get_by_role('button',name='Reveal correct answer')).to_be_visible(timeout=15000)
  assert (await press(0,'green')).status==409
  await expect(page.get_by_text('Unanswered (NULL): 1',exact=False)).to_be_visible()
  await page.get_by_role('button',name='Reveal correct answer').click();await expect(page.get_by_text('Correct: 20%',exact=False)).to_be_visible(timeout=15000)
  await page.get_by_role('button',name='CLASS ENDED',exact=True).click();await page.get_by_role('button',name='End & save report').click();await expect(page.get_by_role('dialog')).to_have_count(0,timeout=15000)
  assert (await press(0,'green')).status==409
  await page.reload(wait_until='domcontentloaded');await page.get_by_role('button',name='Session reports',exact=False).click()
  await expect(page.get_by_text('Hardware protocol verification',exact=True).first).to_be_visible(timeout=15000)
  async with page.expect_download() as d:await page.get_by_role('button',name='Download Hardware protocol verification PDF',exact=True).first.click()
  await(await d.value).save_as(str(OUT/'report.pdf'))
  print('Quiz lock, final answer changes, unanswered count, reveal, end lock and persisted PDF passed')
  await page.get_by_role('button',name='Live dashboard',exact=True).click();await page.set_viewport_size({'width':390,'height':844});await page.screenshot(path=str(OUT/'teacher-mobile.png'));assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth')
  await page.get_by_role('button',name='Button units',exact=True).click();await page.screenshot(path=str(OUT/'hardware-pending.png'))
  outsider=await browser.new_context();anon=await outsider.new_page();await anon.goto('http://localhost:8080/join',wait_until='domcontentloaded');await expect(anon.get_by_text('Page not found',exact=True)).to_be_visible();assert await anon.get_by_role('textbox',name='Session code').count()==0
  assert not errors,errors
  print('Teacher-only screens, removed /join, pending-hardware status and mobile layout passed')
  await browser.close()
asyncio.run(main())
