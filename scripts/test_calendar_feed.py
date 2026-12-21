import unittest
import json
from build_calendar_feed import ROOT, build

class CalendarFeedTests(unittest.TestCase):
    def test_all_day_multiday_and_escaping(self):
        event={'id':'test','name':'Open, Finals','start':'2027-07-10','end':'2027-07-11','venue':'Arena','city':'Leeds','country':'United Kingdom','sourceUrl':'https://example.org'}
        feed=build([event], '20260927T120000Z')
        self.assertIn('DTSTART;VALUE=DATE:20270710',feed)
        self.assertIn('DTEND;VALUE=DATE:20270712',feed)
        self.assertIn('SUMMARY:Open\\, Finals',feed)
        self.assertIn('UID:test@fighteye.app',feed)
        self.assertTrue(feed.endswith('END:VCALENDAR\r\n'))
    def test_committed_feed_matches_catalogue(self):
        events = json.loads((ROOT / 'events-api.json').read_text())
        stamp = max((e.get('verifiedAt', '2026-09-27') for e in events),
                    default='2026-09-27').replace('-', '')+'T000000Z'
        self.assertEqual((ROOT / 'events.ics').read_bytes(),
                         build(events, stamp).encode('utf-8'))

if __name__=='__main__':unittest.main()
