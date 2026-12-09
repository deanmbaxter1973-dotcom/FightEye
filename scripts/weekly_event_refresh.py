#!/usr/bin/env python3
"""Recheck dated FightEye listings, preserving data when a source cannot be verified."""
import json
import re
import sys
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1] / 'fighteye_v195_v196' / 'data'
SPORTDATA_INDEX = 'https://www.sportdata.org/kickboxing/event_list_prod/events.html'
MONTHS = {m.lower(): n for n, m in enumerate('January February March April May June July August September October November December'.split(), 1)}
MONTHS.update({m[:3]: n for m, n in list(MONTHS.items())})

class Element:
    def __init__(self, tag='', attrs=()):
        self.tag = tag
        self.attrs = dict(attrs)
        self.children = []

    def walk(self, tag=None):
        if tag is None or self.tag == tag:
            yield self
        for child in self.children:
            if isinstance(child, Element):
                yield from child.walk(tag)

    def text(self):
        if self.tag in ('script', 'style', 'template'):
            return ''
        parts = (child.text() if isinstance(child, Element) else child for child in self.children)
        return ' '.join(' '.join(parts).split())

    def has_class(self, name):
        return name in (self.attrs.get('class') or '').split()


class Document(HTMLParser):
    VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
            'link', 'meta', 'param', 'source', 'track', 'wbr'}

    def __init__(self, html):
        super().__init__()
        self.root = Element()
        self.stack = [self.root]
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':  # A new row implicitly closes the previous one.
            self.handle_endtag('tr')
        element = Element(tag, attrs)
        self.stack[-1].children.append(element)
        if tag not in self.VOID:
            self.stack.append(element)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Element(tag, attrs))

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                break

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def event_identifier(url, provider):
    parsed = urlsplit(url)
    if parsed.scheme not in ('', 'https'):
        return None
    if provider == 'Kihapp':
        if parsed.netloc not in ('', 'www.kihapp.com', 'kihapp.com'):
            return None
        match = re.fullmatch(r'/tournaments/(\d+)(?:-[^/]+)?/?', parsed.path)
        return match[1] if match else None
    if parsed.netloc not in ('', 'www.sportdata.org', 'sportdata.org'):
        return None
    if not parsed.path.endswith('veranstaltung_info_main.php'):
        return None
    ids = parse_qs(parsed.query).get('vernr', [])
    return ids[0] if len(ids) == 1 and re.fullmatch(r'[0-9]+', ids[0]) else None


ISO_DATE = r'(20[0-9]{2})[.\-/]([0-9]{1,2})[.\-/]([0-9]{1,2})'
SPORTDATA_DATES = re.compile(r'(?<![0-9])' + ISO_DATE + r'(?:\s*[-–—]\s*' + ISO_DATE + r')?(?![0-9])')
MONTH_PATTERN = r'(?:' + '|'.join(MONTHS) + r')'
KIHAPP_DATES = re.compile(
    rf'({MONTH_PATTERN}) ([0-9]{{1,2}})(?:\s+(?:to|and)\s+(?:({MONTH_PATTERN}) )?'
    r'([0-9]{1,2}))?,? (20[0-9]{2})', re.I)


def sportdata_dates(root, event_id):
    results = set()
    for row in root.walk('tr'):
        linked_ids = {event_identifier(link.attrs.get('href') or '', 'Sportdata')
                      for link in row.walk('a')} - {None}
        if linked_ids != {event_id}:
            continue
        # Only a single unambiguous event-date cell counts. A registration
        # window or another date in that row must not be mistaken for it.
        for cell in row.walk('td'):
            if any(child is not cell for child in cell.walk('td')):
                continue
            match = SPORTDATA_DATES.fullmatch(cell.text())
            if match:
                parts = match.groups()
                try:
                    start = date(*map(int, parts[:3]))
                    end = date(*map(int, parts[3:])) if parts[3] else start
                except ValueError:
                    return None
                results.add((start, end))
    return next(iter(results)) if len(results) == 1 else None


def kihapp_dates(root, event_id):
    results = set()
    for hero in (item for item in root.walk('div') if item.has_class('hero-content')):
        linked_ids = {event_identifier(link.attrs.get('href') or '', 'Kihapp')
                      for heading in hero.walk('h1') for link in heading.walk('a')} - {None}
        if linked_ids != {event_id}:
            continue
        for element in (item for item in hero.walk() if item.has_class('dates')):
            match = KIHAPP_DATES.fullmatch(element.text())
            if match:
                month, day, end_month, end_day, year = match.groups()
                start = date(int(year), MONTHS[month.lower()], int(day))
                end = date(int(year), MONTHS[(end_month or month).lower()], int(end_day or day))
                results.add((start, end))
    return next(iter(results)) if len(results) == 1 else None


def dates_from_html(html, source, event_id):
    root = Document(html).root
    result = (kihapp_dates if source == 'Kihapp' else sportdata_dates)(root, event_id)
    if result and result[0] <= result[1]:
        return tuple(day.isoformat() for day in result)
    return None

def fetch(url):
    req = Request(url, headers={'User-Agent':'FightEyeEventCalendar/1.0 (+https://github.com/deanmbaxter1973-dotcom/FightEye)', 'Accept':'text/html'})
    with urlopen(req, timeout=15) as response:
        if response.status != 200: raise ValueError('HTTP '+str(response.status))
        return response.read(1_000_000).decode('utf-8', 'replace')

def update(events, fetcher=fetch, today=None):
    today = today or date.today(); checked = changed = 0
    pages = {}

    def page(url):
        if url not in pages:
            try:
                pages[url] = fetcher(url)
            except (OSError, ValueError, TimeoutError):
                pages[url] = ''
        return pages[url]

    for event in events:
        source = event.get('source', '')
        if source != 'Kihapp' and not source.startswith('Sportdata'): continue
        url = event.get('sourceUrl', '')
        if not url.startswith('https://'): continue
        provider = 'Kihapp' if source == 'Kihapp' else 'Sportdata'
        source_id = event_identifier(url, provider)
        registration_id = event_identifier(event.get('registration') or '', provider)
        if source_id and registration_id and source_id != registration_id:
            continue
        event_id = source_id or registration_id
        if not event_id:  # Generic index without a known event ID.
            continue
        try:
            parsed = dates_from_html(page(url), provider, event_id)
            if not parsed and provider == 'Sportdata' and url != SPORTDATA_INDEX:
                parsed = dates_from_html(page(SPORTDATA_INDEX), provider, event_id)
            if not parsed: continue
            start, end = parsed
            if start > end or abs((date.fromisoformat(start)-date.fromisoformat(event['start'])).days) > 90: continue
            checked += 1
            if (start, end) != (event['start'], event['end']):
                event['start'], event['end'] = start, end
                # A changed date invalidates the old registration deadline.
                event['closing'] = None
                changed += 1
            event['verifiedAt'] = today.isoformat()
        except (OSError, ValueError, TimeoutError) as error:
            print(f"Preserved {event['id']}: {error}", file=sys.stderr)
    return checked, changed

def main():
    api = ROOT / 'events-api.json'; events = json.loads(api.read_text())
    checked, changed = update(events)
    if not checked:
        print('No listing could be verified; retaining existing data.')
        return 0
    api.write_text(json.dumps(events, ensure_ascii=False, indent=2)+'\n')
    js = ROOT / 'events.js'; old = js.read_text()
    athletes = old.split('window.FIGHTEYE_ATHLETES = ', 1)[1].strip().rstrip(';')
    js.write_text('window.FIGHTEYE_EVENTS = '+json.dumps(events, ensure_ascii=False, indent=2)+';\nwindow.FIGHTEYE_ATHLETES = '+athletes+';\n')
    print(f'Verified {checked} listings; updated {changed} dates.')
    return 0
if __name__ == '__main__': raise SystemExit(main())
