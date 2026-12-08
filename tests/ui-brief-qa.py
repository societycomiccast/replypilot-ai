import asyncio,json,re
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[1]
FEATURES={key:{'enabled':True,'globalEnabled':True,'userEnabled':None} for key in ['ai_auto_reply','ai_playground','ai_coaching','manual_replies','whatsapp','instagram','whatsapp_personal','instagram_personal','whatsapp_official','instagram_official','registrations','daily_insights','contact_memory']}
PREF={'business_name':'ComicMaster','prompt':'Friendly, helpful; do not invent facts','knowledge':'ComicMaster Nights takes place every Saturday at Namma Ashram Whitefield, 7:30 PM. Jamming at 9:00 PM.','tone':'Friendly & concise','max_reply_tokens':170,'auto_enabled':True,'pilot_mode':True}
BASE={'ok':True,'user':{'id':'cccccccc-cccc-4ccc-8ccc-cccccccccccc','name':'Community Founder','email':'founder@example.com','role':'admin'},'preferences':PREF,'cloudflare':{'configured':True,'model':'@cf/google/gemma-4-26b-a4b-it','accountId':'a'*32},'channels':[{'platform':'whatsapp','mode':'companion','enabled':True,'lastSeen':None},{'platform':'instagram','mode':'companion','enabled':True,'lastSeen':None}], 'stats':{'conversations':24,'inbound':90,'sent':41,'queued':4},'features':FEATURES,'insights':{'timezone':'Asia/Kolkata','enabled':True,'memory_enabled':True,'last_generated_at':'2026-12-03T02:00:00Z'},'events':[],'models':[{'id':'@cf/google/gemma-4-26b-a4b-it','name':'Gemma 4 26B'}]}
THREAD='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
REPORT={'overview':'Customers asked about performing, booking tickets and the Saturday jamming schedule. The AI shared confirmed show details. One performer is waiting for a confirmed spot.','whatHappened':['12 people asked about Saturday open mic timings.','A performer asked whether they can sing and requested a stage slot.','2 people asked about event ticket booking.'],'actionsTaken':['AI sent the official event time and location to 9 customers.','The team sent the WhatsApp registration link to 2 people.'],'nextSteps':['Operations team: confirm performer spot with Ranjana.','Follow up with Manisha about her reel collaboration.','Check four queued replies in the WhatsApp companion.'],'knowledgeGaps':['What is the current performer ticket price?','Who approves jamming stage slots?','Is a ticket refundable if someone cannot attend?'],'contacts':[{'threadId':THREAD,'name':'Manisha','platform':'whatsapp','whatTheyWanted':'Collaboration on a 2026 highlight reel.','outcome':'AI directed her to the operations team.','followUp':'Review the reel plan and assign a volunteer.','memoryNote':'Wants to volunteer for the event reel.'},{'threadId':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','name':'Guest Performer','platform':'instagram','whatTheyWanted':'Perform a song on Saturday.','outcome':'Ticket link was shared; spot not yet confirmed.','followUp':'Confirm slot with events team.','memoryNote':'Prefers early performance slots.'}]}
DIGEST={'day':'2026-12-02','timezone':'Asia/Kolkata','status':'ready','report':REPORT,'counts':{'total':61,'analyzed':61,'contacts':14,'inbound':36,'aiSent':19,'manualSent':2,'queued':4,'failed':0},'coverage':{'complete':True,'totalMessages':61,'analyzedMessages':61,'provisional':False},'generated_at':'2026-12-03T00:40:00Z','last_error':None}
async def run():
  async with async_playwright() as p:
    browser=await p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
    page=await browser.new_page(viewport={'width':1440,'height':940},device_scale_factor=1)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    async def mock(path,body=None):
      op=parse_qs(urlparse(path).query).get('op',['health'])[0]
      b=json.loads(body) if body else {}
      if op=='health':return {'ok':True,'configured':{'database':True,'encryption':True}}
      if op=='bootstrap':return BASE
      if op=='coach-list':return {'ok':True,'lessons':[]}
      if op=='digest-list':return {'ok':True,'digests':[{k:v for k,v in DIGEST.items() if k!='report'}]}
      if op=='digest-get':return {'ok':True,'digest':DIGEST if parse_qs(urlparse(path).query).get('date',[''])[0]=='2026-12-02' else None}
      if op=='digest-generate':return {'ok':True,'digest':DIGEST,'reused':True}
      if op=='insight-settings':return {'ok':True,'settings':BASE['insights']}
      if op=='inbox':return {'ok':True,'conversations':[{'id':THREAD,'platform':'whatsapp','senderId':'917777777777','displayName':'Manisha','allowed':True,'handoff':False,'lastActivity':'2026-12-03T11:30:00Z','lastBody':'Can we make a reel?','eligibility':'AI enabled · companion delivery'}]}
      if op=='thread':return {'ok':True,'thread':{'id':THREAD,'display_name':'Manisha','sender_id':'917777777777','platform':'whatsapp','allowed':True,'handoff':False,'last_error':None},'messages':[{'id':THREAD,'body':'We should make a reel with all performers. Can you help?','direction':'incoming','source':'user','status':'received','created_at':'2026-12-03T08:00:00Z'}],'hasMore':False,'nextCursor':None,'status':{'ok':True,'text':'AI ready'},'contactMemory':'[2026-12-02] Asked for a wrap-up reel • directed to ops • review collaboration • interested in volunteering'}
      return {'ok':True}
    await page.expose_function('replypilotMock',mock)
    html=(ROOT/'public/index.html').read_text()
    html=re.sub(r'<script src="/app.js" defer></script>','',html)
    html=re.sub(r'<link rel="stylesheet" href="/styles.css"\s*/>','',html)
    await page.set_content(html)
    await page.add_style_tag(content=(ROOT/'public/styles.css').read_text())
    await page.evaluate('''() => { window.fetch=async (path,options={})=>new Response(JSON.stringify(await window.replypilotMock(path,options.body||null)),{status:200,headers:{'content-type':'application/json'}}); }''')
    await page.add_script_tag(content=(ROOT/'public/app.js').read_text())
    await page.wait_for_timeout(300)
    await page.locator('[data-view="brief"]').first.click()
    await page.wait_for_timeout(350)
    assert await page.locator('#brief-enabled').is_checked()
    assert await page.locator('#brief-timezone').input_value()=='Asia/Kolkata'
    await page.locator('#brief-date').fill('2026-12-02')
    await page.locator('#brief-date').dispatch_event('change')
    await page.wait_for_timeout(250)
    assert await page.locator('.brief-headline').count()==1
    assert await page.locator('.brief-contact').count()==2
    assert await page.locator('[data-knowledge-gap]').count()==3
    await page.screenshot(path=str(ROOT/'docs/daily-brief-preview.png'),full_page=True)
    print('Desktop summary render:',await page.locator('#brief-body').inner_text())
    await page.locator('[data-knowledge-gap="0"]').click()
    assert await page.locator('#view-studio').get_attribute('class')=='page active'
    assert 'To verify with the team' in await page.locator('#ai-knowledge').input_value()
    await page.locator('[data-view="inbox"]').first.click()
    await page.wait_for_timeout(200)
    assert await page.locator('.contact-memory-card').count()==1
    await page.screenshot(path=str(ROOT/'docs/contact-memory-preview.png'),full_page=True)
    await page.set_viewport_size({'width':390,'height':844})
    await page.locator('[data-view="brief"]').last.click()
    await page.wait_for_timeout(250)
    await page.screenshot(path=str(ROOT/'docs/daily-brief-mobile-preview.png'),full_page=True)
    print('MOBILE overflows?',await page.evaluate('document.documentElement.scrollWidth > innerWidth'))
    print('Browser errors:',errors)
    assert not errors,errors
    await browser.close()
if __name__=='__main__': asyncio.run(run())
