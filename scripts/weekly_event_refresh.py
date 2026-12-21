#!/usr/bin/env python3
"""Recheck dated FightEye listings, preserving data when a source cannot be verified."""
import json
import re
import sys
from datetime import date
from dataclasses import dataclass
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
        self.parent = None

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
        elif tag in ('td', 'th'):
            # HTML permits omitted closing cell tags. Only close a cell in
            # the current row, not an enclosing table's cell.
            for index in range(len(self.stack) - 1, 0, -1):
                if self.stack[index].tag == 'tr':
                    break
                if self.stack[index].tag in ('td', 'th'):
                    del self.stack[index:]
                    break
        element = Element(tag, attrs)
        element.parent = self.stack[-1]
        self.stack[-1].children.append(element)
        if tag not in self.VOID:
            self.stack.append(element)

    def handle_startendtag(self, tag, attrs):
        element = Element(tag, attrs)
        element.parent = self.stack[-1]
        self.stack[-1].children.append(element)

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                break

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def event_identifier(url, provider):
    try:
        parsed = urlsplit(url)
    except (ValueError, TypeError):
        return None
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


@dataclass(frozen=True)
class DateLookup:
    state: str
    dates: tuple[str, str] | None = None


ABSENT = DateLookup('absent')      # No identifiable event row/header was found.
INVALID = DateLookup('invalid')    # The event was identified, but its date was not.
CONFLICT = DateLookup('conflict')  # More than one date or event identity was found.


def verified_dates(results):
    if len(results) > 1:
        return CONFLICT
    if not results:
        return INVALID
    start, end = next(iter(results))
    if end < start:
        return INVALID
    return DateLookup('verified', (start.isoformat(), end.isoformat()))


def direct_cells(row):
    return [cell for cell in row.children if isinstance(cell, Element)
            and cell.tag in ('td', 'th')]


def registration_label(value):
    return bool(re.search(r'registr|anmeld|anmäln|entry|entries|deadline|closing',
                          value.lower()))


def column_labels(row):
    """Use explicit table headers when present; never infer from a date elsewhere."""
    cells = direct_cells(row)
    table = row.parent
    while table is not None and table.tag != 'table':
        table = table.parent
    if table is None:
        return []
    for heading in table.walk('tr'):
        # Ignore nested table headers and monthly / colspan separator rows.
        owner = heading.parent
        while owner is not None and owner.tag != 'table':
            owner = owner.parent
        if owner is not table:
            continue
        columns = direct_cells(heading)
        if (len(columns) == len(cells) and all(c.tag == 'th' for c in columns)
                and all(c.attrs.get('colspan', '1') == '1' for c in columns)):
            return [c.text() for c in columns]
    return []


def sportdata_event_cell(row, event_id):
    """Accept a named event-date column or the Sportdata calendar row schema.

    The published calendar is date | country flag | event link. Do not scan
    arbitrary cells: a registration window is not a competition date.
    """
    cells = direct_cells(row)
    if not cells or any(c.tag != 'td' for c in cells):
        return None
    labels = column_labels(row)
    if labels:
        candidates = [i for i, label in enumerate(labels)
                      if not registration_label(label) and
                      re.fullmatch(r'(?:event |competition |tournament )?(?:date|dates|datum)', label.strip(), re.I)]
        if len(candidates) != 1:
            return None
        cell = cells[candidates[0]]
    else:
        # Calendar index rows have a flag image and a separate event link.
        if (len(cells) != 3 or not any(cells[1].walk('img'))
                or not any(event_identifier(link.attrs.get('href') or '', 'Sportdata') == event_id
                           for link in cells[2].walk('a'))):
            return None
        cell = cells[0]
    description = ' '.join(str(cell.attrs.get(k) or '') for k in
                           ('class', 'id', 'headers', 'data-label', 'aria-label'))
    if registration_label(description):
        return None
    return cell


def sportdata_lookup(root, event_id):
    results = set()
    found = False
    invalid = False
    for row in root.walk('tr'):
        if any(child is not row for child in row.walk('tr')):
            continue
        linked_ids = {event_identifier(link.attrs.get('href') or '', 'Sportdata')
                      for link in row.walk('a')} - {None}
        if event_id not in linked_ids:
            continue
        found = True
        if linked_ids != {event_id}:
            return CONFLICT
        cell = sportdata_event_cell(row, event_id)
        match = SPORTDATA_DATES.fullmatch(cell.text()) if cell else None
        if not match:
            invalid = True
            continue
        parts = match.groups()
        try:
            start = date(*map(int, parts[:3]))
            end = date(*map(int, parts[3:])) if parts[3] else start
            if end < start:
                invalid = True
                continue
            results.add((start, end))
        except ValueError:
            invalid = True
    if not found:
        return ABSENT
    if len(results) > 1:
        return CONFLICT
    if invalid:
        return INVALID
    return verified_dates(results)


def kihapp_lookup(root, event_id):
    results = set()
    found = False
    invalid = False
    for hero in (item for item in root.walk('div') if item.has_class('hero-content')):
        linked_ids = {event_identifier(link.attrs.get('href') or '', 'Kihapp')
                      for heading in hero.walk('h1') for link in heading.walk('a')} - {None}
        if event_id not in linked_ids:
            continue
        found = True
        if linked_ids != {event_id}:
            return CONFLICT
        elements = [item for item in hero.walk() if item.has_class('dates')]
        if not elements:
            invalid = True
        for element in elements:
            if registration_label(' '.join(str(element.attrs.get(k) or '') for k in
                                           ('class', 'id', 'data-label', 'aria-label'))):
                invalid = True
                continue
            match = KIHAPP_DATES.fullmatch(element.text())
            if not match:
                invalid = True
                continue
            month, day, end_month, end_day, year = match.groups()
            try:
                start = date(int(year), MONTHS[month.lower()], int(day))
                end = date(int(year), MONTHS[(end_month or month).lower()], int(end_day or day))
                if end < start:
                    invalid = True
                    continue
                results.add((start, end))
            except (ValueError, KeyError):
                invalid = True
    if not found:
        return ABSENT
    if len(results) > 1:
        return CONFLICT
    if invalid:
        return INVALID
    return verified_dates(results)


def lookup_dates(html, source, event_id):
    if not html:
        return ABSENT
    root = Document(html).root
    return (kihapp_lookup if source == 'Kihapp' else sportdata_lookup)(root, event_id)


def dates_from_html(html, source, event_id):
    """Compatibility helper for callers that only need the verified dates."""
    return lookup_dates(html, source, event_id).dates


def reconcile_lookups(*lookups):
    """Only use a matching date if all identifiable listings agree.

    Missing/unavailable pages are neutral. Malformed or conflicting matching
    listings veto the update; they must never be treated as an absent page.
    """
    if any(result.state in ('invalid', 'conflict') for result in lookups):
        return None
    dates = {result.dates for result in lookups if result.state == 'verified'}
    return next(iter(dates)) if len(dates) == 1 else None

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
            primary = lookup_dates(page(url), provider, event_id)
            if provider == 'Sportdata' and url != SPORTDATA_INDEX:
                # Independently inspect the index when available, including
                # when the detail page looks valid. A disagreement is a veto.
                secondary = lookup_dates(page(SPORTDATA_INDEX), provider, event_id)
                parsed = reconcile_lookups(primary, secondary)
            else:
                parsed = reconcile_lookups(primary)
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
