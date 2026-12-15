import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { JobBoard } from './job-board';

describe('JobBoard', () => {
  function board(items: unknown[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(JobBoard);
    TestBed.inject(HttpTestingController).expectOne('/api/embroidery/jobs').flush(items);
    fixture.detectChanges();
    return fixture;
  }

  it('distinguishes a pending request and a failed load from an empty board', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(JobBoard);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=status]').textContent).toContain('Loading');
    TestBed.inject(HttpTestingController).expectOne('/api/embroidery/jobs')
      .flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Unable to load');
    expect(fixture.nativeElement.querySelector('.empty')).toBeNull();
  });

  it('expands and collapses each status independently without changing totals', () => {
    const fixture = board(Array.from({ length: 29 }, (_, id) => ({
      id, status: id < 7 ? 'PENDING' : id < 11 ? 'IN_PROGRESS' : 'COMPLETED',
      receivedAt: '2026-11-05',
    })));
    const page = fixture.nativeElement;
    const buttons = Array.from<HTMLButtonElement>(page.querySelectorAll('section button'));
    expect(buttons.map(b => b.textContent?.trim())).toEqual(['Show 5 more', 'Show 2 more', 'Show 17 more']);
    expect(page.querySelectorAll('article')).toHaveLength(5);
    buttons[0].click();
    fixture.detectChanges();
    expect(page.querySelectorAll('article')).toHaveLength(10);
    expect(buttons[0].getAttribute('aria-expanded')).toBe('true');
    expect(buttons[0].textContent).toContain('Show less');
    expect(page.querySelector('[role=status]').textContent).toContain('29 jobs');
    buttons[0].click();
    fixture.detectChanges();
    expect(page.querySelectorAll('article')).toHaveLength(5);
  });

  it('previews the empty board and restores jobs without another API request', () => {
    const fixture = board([{ id: 1, status: 'PENDING', receivedAt: '2026-11-05' }]);
    const page = fixture.nativeElement;
    const button = page.querySelector('button.demo');
    button.click();
    fixture.detectChanges();
    expect(page.textContent).toContain('No embroidery job');
    expect(page.querySelector('aside')).toBeNull();
    expect(button.textContent).toContain('Restore jobs');
    button.click();
    fixture.detectChanges();
    expect(page.querySelectorAll('article')).toHaveLength(1);
    TestBed.inject(HttpTestingController).verify();
  });

  it('distinguishes jobs received on the same date in different years', () => {
    const page = board([2025, 2026].map(year => ({
      id: year, status: 'PENDING', receivedAt: `${year}-12-10T12:00:00Z`,
    }))).nativeElement;
    const dates = page.querySelectorAll('article footer > span:last-child');
    expect(dates[0].textContent).toContain('2025');
    expect(dates[1].textContent).toContain('2026');
  });

  it('shows the empty message without a filter', () => {
    const page = board([]).nativeElement;
    expect(page.textContent).toContain('No embroidery job');
    expect(page.querySelector('select')).toBeNull();
  });

  it('keeps separate cards for items from one client and distinguishes an empty filter', () => {
    const item = { client: 'ABC', product: 'Polo', place: 'BACK', status: 'PENDING', receivedAt: '2026-11-05' };
    const fixture = board([
      { ...item, id: 1, stitchText: 'Crew' },
      { ...item, id: 2, logoPreview: '/logo.png' },
    ]);
    const page = fixture.nativeElement;
    const cards = page.querySelectorAll('article');
    expect(cards.length).toBe(2);
    expect(cards[0].querySelector('a').getAttribute('href')).toBe('/embroidery/jobs/1');
    expect(page.querySelector('article button, dialog')).toBeNull();
    for (const value of ['Polo', 'Back', 'Crew']) expect(cards[0].textContent).toContain(value);
    expect(cards[0].querySelector('img')).toBeNull();
    expect(cards[1].querySelector('img').getAttribute('src')).toBe('/logo.png');
    expect(cards[1].querySelector('.stitch').textContent.trim()).toBe('');
    expect(cards[1].querySelector('img').alt).toBe('Logo preview for ABC on Polo');
    const filter = page.querySelector('select');
    filter.value = 'COMPLETED';
    filter.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(page.textContent).toContain('No embroidery job found');
    expect(page.querySelector('aside').textContent).toContain('2');
  });
});
