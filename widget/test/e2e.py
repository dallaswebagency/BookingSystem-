"""End-to-end run of the demo widget in Chromium. Usage: python3 widget/test/e2e.py [outdir]"""
import sys, pathlib
from playwright.sync_api import sync_playwright, expect

root = pathlib.Path(__file__).resolve().parents[2]
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/cb-shots'); out.mkdir(parents=True, exist_ok=True)
url = (root / 'demo' / 'test-host.html').as_uri()
errors = []

def run(p, name, viewport, full):
    b = p.chromium.launch()
    pg = b.new_page(viewport=viewport, device_scale_factor=1)
    pg.on('console', lambda m: errors.append(f'{name} console {m.type}: {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(f'{name} pageerror: {e}'))
    pg.goto(url)
    w = pg.locator('[data-cleanbook-demo]')
    shot = lambda n: pg.screenshot(path=str(out / f'{name}-{n}.png'), full_page=full)

    # Step 1: area check, bad then good
    pg.fill('#cb-postal', 'M5V 2T6'); pg.click('[data-act="postal-check"]')
    expect(pg.get_by_text("we don't clean in that area")).to_be_visible()
    pg.fill('#cb-postal', 't2p1j9')
    expect(pg.get_by_text('we clean in Calgary')).to_be_visible()
    pg.click('[data-act="home"][data-id="house"]')
    pg.click('[data-act="bath"][data-d="1"]'); pg.click('[data-act="bath"][data-d="1"]')
    pg.select_option('#cb-sqft', '1000-1500')
    shot('1-home')
    pg.click('.bar [data-act="next"]' if viewport['width'] < 860 else '.nav [data-act="next"]')

    # Step 2: frequency + extras + modifier
    expect(pg.get_by_text('How often, and any extras?')).to_be_visible()
    pg.click('[data-act="extra"][data-id="fridge"]')
    pg.click('[data-act="extra"][data-id="laundry"]')
    pg.click('[data-act="xq"][data-id="laundry"][data-d="1"]')
    pg.check('[data-field="mod"][data-id="pets"]')
    shot('2-extras')
    nxt = '.bar [data-act="next"]' if viewport['width'] < 860 else '.nav [data-act="next"]'
    pg.click(nxt)

    # Step 3: calendar
    pg.locator('.day.av').first.wait_for()
    shot('3a-calendar')
    pg.locator('.day.av').first.click()
    pg.locator('[data-act="win"]:not([disabled])').first.click()
    shot('3b-time')
    pg.click(nxt)

    # Step 4: details with validation
    pg.fill('#cb-firstName', 'Jordan'); pg.fill('#cb-lastName', 'Lee')
    pg.fill('#cb-email', 'jordan@'); pg.locator('#cb-phone').focus()
    pg.fill('#cb-phone', '4035550199')
    pg.fill('#cb-address', '123 Example Street SW')
    pg.fill('#cb-email', 'jordan@example.com')
    assert pg.locator('#cb-email').input_value() == 'jordan@example.com', 'typing kept focus and value'
    pg.select_option('#cb-access', 'code')
    pg.fill('#cb-notes', 'Lockbox code will be texted the day before.')
    shot('4-details')
    pg.click(nxt)

    # Step 5: review, terms gate, book
    expect(pg.get_by_text('Check and book')).to_be_visible()
    book = pg.locator('.bar [data-act="book"]' if viewport['width'] < 860 else '.nav [data-act="book"]')
    assert book.is_disabled(), 'cannot book before agreeing to terms'
    pg.check('[data-field="terms"]')
    shot('5-review')
    if viewport['width'] < 860:
        pg.click('[data-act="toggle-sum"]'); shot('5b-summary-open'); pg.click('[data-act="toggle-sum"]')
    events = []
    pg.evaluate("window.__ev=[];addEventListener('cleanbook:booking_completed',e=>window.__ev.push(e.detail))")
    pg.locator('.bar [data-act="book"]' if viewport['width'] < 860 else '.nav [data-act="book"]').click()
    expect(pg.get_by_text("You're booked")).to_be_visible(timeout=5000)
    ev = pg.evaluate('window.__ev')
    assert ev and ev[0]['reference'].startswith('DEMO-'), ev
    shot('6-done')
    b.close()
    return ev[0]

with sync_playwright() as p:
    d = run(p, 'desktop', {'width': 1180, 'height': 900}, True)
    m = run(p, 'mobile', {'width': 390, 'height': 844}, False)

print('desktop booking event:', d)
print('mobile booking event:', m)
print('errors:', errors or 'none')
