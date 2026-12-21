import json
import unittest
from datetime import date
from weekly_event_refresh import ROOT, dates_from_html, lookup_dates, update

INDEX = 'https://www.sportdata.org/kickboxing/event_list_prod/events.html'
DETAIL = 'https://www.sportdata.org/kickboxing/set-online/veranstaltung_info_main.php?vernr='
KIHAPP = 'https://www.kihapp.com/tournaments/123-cup'
TODAY = date(2026, 12, 9)


def row(event_id, dates, title='Championship'):
    return f'<tr><td>{dates}</td><td><img alt="Denmark" src="flag.png"></td><td><a href="{DETAIL}{event_id}">{title}</a></td></tr>'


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

    def test_registration_period_not_substituted_for_missing_event_date(self):
        event = entry(sourceUrl=DETAIL + '2865')
        original = event.copy()
        html = table(
            '<tr><th>Event date</th><th>Event</th><th>Registration</th></tr>',
            f'<tr><td>TBC</td><td><a href="{DETAIL}2865">Cup</a></td>'
            '<td>2027-01-01 - 2027-01-22</td></tr>')
        self.assertEqual(lookup_dates(html, 'Sportdata', '2865').state, 'invalid')
        self.assertEqual(update([event], lambda _: html, TODAY), (0, 0))
        self.assertEqual(event, original)

    def test_registration_only_unlabelled_row_is_not_event_date(self):
        event = entry(sourceUrl=DETAIL + '2865')
        original = event.copy()
        html = table(f'<tr><td>2027-01-01 - 2027-01-22</td>'
                     f'<td><a href="{DETAIL}2865">Cup</a></td></tr>')
        self.assertEqual(update([event], lambda _: html, TODAY), (0, 0))
        self.assertEqual(event, original)

    def test_registration_in_first_column_still_uses_labelled_event_date(self):
        html = table(
            '<tr><th>Registration</th><th>Event date</th><th>Event</th></tr>',
            '<tr><td>2027-01-01 - 2027-01-22</td><td>2027-02-05 - 2027-02-06</td>'
            f'<td><a href="{DETAIL}2865">Cup</a></td></tr>')
        self.assertEqual(dates_from_html(html, 'Sportdata', '2865'),
                         ('2027-02-05', '2027-02-06'))

    def test_matching_but_invalid_detail_cannot_be_overwritten_by_index(self):
        verified_index = table(row('2865', '2027-02-05 - 2027-02-06'))
        for detail in (
            table(row('2865', '2027-02-05'), row('2865', '2027-02-27')),
            table(row('2865', '2027-02-30')),
            table(row('2865', 'TBC')),
            table(row('2865', '2027-02-05'), row('2865', 'TBC')),
        ):
            with self.subTest(detail=detail):
                event = entry(sourceUrl=DETAIL + '2865')
                original = event.copy()
                self.assertEqual(update([event], lambda url: verified_index if url == INDEX else detail, TODAY), (0, 0))
                self.assertEqual(event, original)

    def test_valid_sources_that_disagree_preserve_event(self):
        event = entry(sourceUrl=DETAIL + '2865')
        original = event.copy()
        def fetch(url):
            return table(row('2865', '2027-02-05' if url == INDEX else '2027-02-27'))
        self.assertEqual(update([event], fetch, TODAY), (0, 0))
        self.assertEqual(event, original)

    def test_valid_detail_with_conflicting_index_preserves_event(self):
        event = entry(sourceUrl=DETAIL + '2865')
        original = event.copy()
        detail = table(row('2865', '2027-02-05'))
        index = table(row('2865', '2027-02-05'), row('2865', '2027-02-27'))
        self.assertEqual(update([event], lambda url: index if url == INDEX else detail, TODAY), (0, 0))
        self.assertEqual(event, original)

    def test_valid_detail_with_absent_index_can_update(self):
        event = entry(sourceUrl=DETAIL + '2865')
        detail = table(row('2865', '2027-02-05 - 2027-02-06'))
        self.assertEqual(update([event], lambda url: '' if url == INDEX else detail, TODAY), (1, 1))
        self.assertEqual((event['start'], event['end']), ('2027-02-05', '2027-02-06'))

    def test_missing_detail_uses_matching_index_without_erasing_same_date_deadline(self):
        event = entry(sourceUrl=DETAIL + '2865', start='2027-02-05',
                      end='2027-02-06', closing='2027-01-22')
        detail = '<html><title>Verify you are human</title></html>'
        index = table(row('2865', '2027-02-05 - 2027-02-06'))
        self.assertEqual(update([event], lambda url: index if url == INDEX else detail, TODAY), (1, 0))
        self.assertEqual(event['closing'], '2027-01-22')

    def test_registration_marked_date_cell_rejected(self):
        html = table(f'<tr><td class="registration-dates">2027-01-01 - 2027-01-22</td>'
                     f'<td><img src="flag.png"></td><td><a href="{DETAIL}2865">Cup</a></td></tr>')
        self.assertEqual(lookup_dates(html, 'Sportdata', '2865').state, 'invalid')

    def test_omitted_cell_end_tags(self):
        html = table(f'<tr><td>2027.02.27<td><img src="flag.png"><td>'
                     f'<a href="{DETAIL}2938">Chikudo</a></tr>')
        self.assertEqual(dates_from_html(html, 'Sportdata', '2938'), ('2027-02-27', '2027-02-27'))

    def test_kihapp_conflicting_or_invalid_dates_preserve_event(self):
        for html in (hero('123', 'Feb 13 and 14, 2027') + hero('123', 'Feb 27, 2027'),
                     hero('123', 'Feb 30, 2027'),
                     hero('123', 'Feb 27, 2027') + hero('123', 'TBC')):
            with self.subTest(html=html):
                event = entry(source='Kihapp', sourceUrl=KIHAPP)
                original = event.copy()
                self.assertEqual(update([event], lambda _: html, TODAY), (0, 0))
                self.assertEqual(event, original)

    def test_february_event_identity_and_deadline_preservation(self):
        records = json.loads((ROOT / 'events-api.json').read_text())
        assert_records = {
            'danish-open-2027': ('2027-02-05', '2027-02-06', '2027-01-22', '2865'),
            'chikudo-cup-2027': ('2027-02-27', '2027-02-27', '2027-02-22', '2938'),
        }
        # The live event dates may legitimately change later, so test the
        # published fixture through the refresh rather than hard-code a
        # permanent date assertion against the rolling live catalogue.
        for event_id, (start, end, closing, sportdata_id) in assert_records.items():
            event = next(e for e in records if e['id'] == event_id)
            self.assertEqual(event['sourceUrl'], event['registration'])
            self.assertIn('vernr=' + sportdata_id, event['sourceUrl'])
            sample = dict(event, start=start, end=end, closing=closing)
            date_text = start if start == end else start + ' - ' + end
            html = table(row(sportdata_id, date_text))
            self.assertEqual(update([sample], lambda _: html, TODAY), (1, 0))
            self.assertEqual(sample['closing'], closing)

    def test_app_and_api_catalogues_match(self):
        records = json.loads((ROOT / 'events-api.json').read_text())
        js = (ROOT / 'events.js').read_text()
        mirrored, _ = json.JSONDecoder().raw_decode(js.split(' = ', 1)[1])
        self.assertEqual(records, mirrored)


if __name__ == '__main__':
    unittest.main()
