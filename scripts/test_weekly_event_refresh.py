import json
import unittest
from datetime import date
from weekly_event_refresh import ROOT, dates_from_html, update

INDEX = 'https://www.sportdata.org/kickboxing/event_list_prod/events.html'
DETAIL = 'https://www.sportdata.org/kickboxing/set-online/veranstaltung_info_main.php?vernr='
KIHAPP = 'https://www.kihapp.com/tournaments/123-cup'
TODAY = date(2026, 12, 9)


def row(event_id, dates, title='Championship'):
    return f'<tr><td>{dates}</td><td><a href="{DETAIL}{event_id}">{title}</a></td></tr>'


def table(*rows):
    return '<table>' + ''.join(rows) + '</table>'


def hero(event_id, dates):
    return (f'<div class="hero-content"><h1><a href="/tournaments/{event_id}-cup">'
            f'Cup</a></h1><span class="dates">{dates}</span></div>')


def entry(**values):
    return dict({'id': 'x', 'name': 'Danish Open 2027', 'source': 'Sportdata calendar',
                 'sourceUrl': INDEX, 'start': '2027-01-30', 'end': '2027-01-30',
                 'closing': '2027-01-25'}, **values)


class WeeklyRefreshTests(unittest.TestCase):
    def test_first_date_and_matching_title_elsewhere_do_not_mix(self):
        html = table(row('7777', '2026-11-29 - 2026-12-04', 'Danish Open 2027'),
                     row('2865', '2027.02.05 – 2027.02.06'))
        event = entry(registration=DETAIL + '2865')
        self.assertEqual(update([event], lambda _: html, TODAY), (1, 1))
        self.assertEqual((event['start'], event['end']), ('2027-02-05', '2027-02-06'))

    def test_single_day_and_range_on_same_page(self):
        html = table(row('2865', '2027-02-05 - 2027-02-06'),
                     row('2938', '2027-02-27'))
        self.assertEqual(dates_from_html(html, 'Sportdata', '2938'), ('2027-02-27', '2027-02-27'))
        self.assertEqual(dates_from_html(html, 'Sportdata', '2865'), ('2027-02-05', '2027-02-06'))

    def test_unidentified_generic_calendar_skipped_without_fetch(self):
        event = entry()
        before = event.copy()
        self.assertEqual(update([event], lambda _: self.fail('Unexpected fetch'), TODAY), (0, 0))
        self.assertEqual(event, before)

    def test_no_matching_row_preserves_deadline(self):
        event = entry(sourceUrl=DETAIL + '2865')
        before = event.copy()
        html = table(row('7777', '2027-02-27', 'Danish Open 2027'))
        self.assertEqual(update([event], lambda _: html, TODAY), (0, 0))
        self.assertEqual(event, before)

    def test_conflicting_rows_and_unrelated_page_dates_preserved(self):
        event = entry(sourceUrl=DETAIL + '2865')
        before = event.copy()
        for html in (table(row('2865', '2027-02-05'), row('2865', '2027-02-27')),
                     '<h1>Danish Open 2027</h1><p>2027-02-27</p>',
                     table(row('2865', '2027-02-30')),
                     table(row('2865', '2027-02-07 - 2027-02-05'))):
            with self.subTest(html=html):
                self.assertEqual(update([event], lambda _: html, TODAY), (0, 0))
                self.assertEqual(event, before)

    def test_index_fallback_reused_and_still_requires_same_id(self):
        calls = []

        def fetch(url):
            calls.append(url)
            if url != INDEX:
                raise OSError('detail page unavailable')
            return table(row('7777', '2027-01-30'), row('2865', '2027-02-05 - 2027-02-06'),
                         row('2938', '2027-02-27'))

        first = entry(sourceUrl=DETAIL + '2865')
        second = entry(sourceUrl=DETAIL + '2938')
        self.assertEqual(update([first, second], fetch, TODAY), (2, 2))
        self.assertEqual((first['start'], second['start']), ('2027-02-05', '2027-02-27'))
        self.assertEqual(calls.count(INDEX), 1)

    def test_conflicting_configured_ids_skipped(self):
        event = entry(sourceUrl=DETAIL + '2865', registration=DETAIL + '2938')
        self.assertEqual(update([event], lambda _: self.fail('Unexpected fetch'), TODAY), (0, 0))

    def test_kihapp_hero_and_range(self):
        html = '<p>October 2 to 4, 2026</p>' + hero('777', 'Oct 2 to 4, 2026') + hero('123', 'Feb 13 and 14, 2027')
        self.assertEqual(dates_from_html(html, 'Kihapp', '123'), ('2027-02-13', '2027-02-14'))
        self.assertEqual(dates_from_html(hero('123', 'October 2 to 4, 2026'), 'Kihapp', '123'),
                         ('2026-10-02', '2026-10-04'))

    def test_failure_preserves_entry(self):
        event = entry(source='Kihapp', sourceUrl=KIHAPP)
        before = event.copy()
        self.assertEqual(update([event], lambda _: (_ for _ in ()).throw(OSError('offline')), TODAY), (0, 0))
        self.assertEqual(event, before)

    def test_changed_date_clears_closing(self):
        event = entry(source='Kihapp', sourceUrl=KIHAPP)
        self.assertEqual(update([event], lambda _: hero('123', 'February 6, 2027'), TODAY), (1, 1))
        self.assertEqual((event['start'], event['closing']), ('2027-02-06', None))

    def test_same_date_keeps_closing(self):
        event = entry(sourceUrl=DETAIL + '2865')
        self.assertEqual(update([event], lambda _: table(row('2865', '2027-01-30')), TODAY), (1, 0))
        self.assertEqual(event['closing'], '2027-01-25')

    def test_app_and_api_catalogues_match(self):
        records = json.loads((ROOT / 'events-api.json').read_text())
        js = (ROOT / 'events.js').read_text()
        mirrored, _ = json.JSONDecoder().raw_decode(js.split(' = ', 1)[1])
        self.assertEqual(records, mirrored)


if __name__ == '__main__':
    unittest.main()
