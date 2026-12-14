import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccountService } from '../auth/account.service';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { JobDetails } from './job-details';

describe('JobDetails', () => {
  const job = { id: 4, status: 'IN_PROGRESS', orderStatus: 'IN_PRODUCTION', receivedAt: '2026-11-05' };
  function create(role: string, id = '4') {
    TestBed.configureTestingModule({ providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: AccountService, useValue: { account: () => ({ role }) } },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id })) } },
    ] });
    return TestBed.createComponent(JobDetails);
  }

  function details(role: string, failure?: number, item = job) {
    const fixture = create(role);
    const request = TestBed.inject(HttpTestingController).expectOne('/api/embroidery/jobs/4');
    if (failure) request.flush(null, { status: failure, statusText: 'Request failed' });
    else request.flush({ job: item, history: [] });
    fixture.detectChanges();
    return fixture;
  }

  it('rejects malformed job links before contacting the API', () => {
    const fixture = create('EMBROIDERY_EMPLOYEE', 'invalid');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Job not found');
    TestBed.inject(HttpTestingController).verify();
  });

  it('retries a failed logo download, preserves the filename and releases the object URL', () => {
    const item = { ...job, dstFilename: 'team.dst', dstSource: 'SALES' };
    const fixture = details('SALES_REPRESENTATIVE', undefined, item);
    const page = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/embroidery/jobs/4/logo';
    page.querySelector('.logo button').click();
    http.expectOne(url).flush(new Blob(), { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]').textContent).toContain('Unable to download');

    vi.useFakeTimers();
    const revoke = vi.fn();
    const createUrl = vi.fn(() => 'blob:https://example.org/logo');
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      class DownloadURL extends URL {
        static override createObjectURL = createUrl;
        static override revokeObjectURL = revoke;
      }
      vi.stubGlobal('URL', DownloadURL);
      page.querySelector('.logo button').click();
      const request = http.expectOne(url);
      expect(request.request.responseType).toBe('blob');
      const file = new Blob(['stitches']);
      request.flush(file);
      fixture.detectChanges();
      expect(page.querySelector('[role=alert]')).toBeNull();
      expect(createUrl).toHaveBeenCalledWith(file);
      expect(click).toHaveBeenCalledOnce();
      expect(click.mock.contexts[0]).toMatchObject({ download: 'team.dst', href: 'blob:https://example.org/logo' });
      vi.advanceTimersByTime(1000);
      expect(revoke).toHaveBeenCalledWith('blob:https://example.org/logo');
    } finally {
      click.mockRestore();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('offers a way back to the board for a missing job', () => {
    const page = details('EMBROIDERY_EMPLOYEE', 404).nativeElement;
    expect(page.querySelector('h1').textContent).toContain('Job not found');
    expect(page.querySelector('.missing a').getAttribute('href')).toBe('/embroidery/jobs');
    expect(page.querySelector('button[aria-haspopup]')).toBeNull();
  });

  it('keeps temporary failures separate from missing jobs', () => {
    const page = details('EMBROIDERY_EMPLOYEE', 503).nativeElement;
    expect(page.querySelector('[role=alert]').textContent).toContain('Unable to load job details.');
    expect(page.querySelector('.missing')).toBeNull();
  });

  it('identifies caps without inventing stitch instructions', () => {
    const cap = { ...job, category: 'ACCESSORIES', product: 'Baseball cap', place: 'BIG_FRONT',
      client: 'Transport Bouchard', size: 'One size', quantity: 15, dstFilename: 'bouchard-logo.dst' };
    const page = details('EMBROIDERY_EMPLOYEE', undefined, cap).nativeElement;
    expect(page.querySelector('.diagram .cap').dataset.place).toBe('BIG_FRONT');
    expect(page.querySelector('.sub').textContent).not.toContain(cap.client);
    expect(page.textContent).toContain('No text');
    expect(page.textContent).toContain('bouchard-logo.dst');
  });

  it.each(['DRAFT', 'REVIEWED', 'READY'])('keeps a job on a %s order read-only', orderStatus => {
    const page = details('EMBROIDERY_EMPLOYEE', undefined, { ...job, orderStatus }).nativeElement;
    expect(page.querySelector('button[aria-haspopup]')).toBeNull();
    expect(page.textContent).toContain('Only approved orders');
  });

  it('does not infer historical statuses or stitch instructions from a logo', () => {
    const item = { ...job, status: 'COMPLETED', orderStatus: 'READY', stitchText: 'ABC', logoPreview: '/abc.png' };
    const page = details('EMBROIDERY_EMPLOYEE', undefined, item).nativeElement;
    expect(page.querySelector('.history').textContent).toContain('Received');
    expect(page.querySelector('.history').textContent).not.toContain('Pending');
    expect(page.querySelector('.place dd.note').textContent.trim()).toBe('“ABC”');
    expect(page.querySelector('button[aria-haspopup]')).toBeNull();
  });

  it('keeps sales access read-only', () => {
    const page = details('SALES_REPRESENTATIVE').nativeElement;
    expect(page.querySelector('section button')).toBeNull();
    expect(page.textContent).toContain('EMB-4');
  });

  function openEditor(item = job) {
    const fixture = details('EMBROIDERY_EMPLOYEE', undefined, item);
    const page = fixture.nativeElement;
    const dialog = page.querySelector('dialog');
    page.querySelectorAll('dialog')[1].showModal = () => {};
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    page.querySelector('section button').click();
    fixture.detectChanges();
    const select = page.querySelector('dialog select');
    const confirmation = page.querySelectorAll('dialog')[1];
    return { fixture, page, select, dialog, confirmation };
  }

  it('prevents empty, unchanged, oversized and duplicate saves and keeps failed edits open', () => {
    const { fixture, page, dialog, confirmation } = openEditor();
    const editor = fixture.componentInstance;
    const current = editor.details()!.job;
    const send = (status: string, note = '') => editor.save(current, status, note, dialog, confirmation);
    const http = TestBed.inject(HttpTestingController);
    send('');
    send(current.status);
    send('COMPLETED', 'x'.repeat(301));
    http.verify();
    send('COMPLETED', '  checked  ');
    send('COMPLETED');
    const request = http.expectOne('/api/embroidery/jobs/4/status');
    expect(request.request.body.note).toBe('checked');
    request.flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    expect(page.querySelector('[role=alert]').textContent).toContain('Unable to save');
    expect(editor.saving()).toBeNull();
    expect(editor.details()!.job.status).toBe('IN_PROGRESS');
  });

  it('distinguishes an order that became ineligible from a backwards transition', () => {
    const { fixture, page, dialog, confirmation } = openEditor();
    const editor = fixture.componentInstance;
    editor.save(editor.details()!.job, 'COMPLETED', '', dialog, confirmation);
    TestBed.inject(HttpTestingController).expectOne('/api/embroidery/jobs/4/status')
      .flush(null, { status: 422, statusText: 'Unprocessable Content' });
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]').textContent).toContain('Only approved orders');
    expect(dialog.open).toBe(true);
    expect(editor.details()!.job.status).toBe('IN_PROGRESS');
  });

  it('closes the editor when the job disappears during a save', () => {
    const { fixture, page, dialog, confirmation } = openEditor();
    const editor = fixture.componentInstance;
    editor.save(editor.details()!.job, 'COMPLETED', '', dialog, confirmation);
    TestBed.inject(HttpTestingController).expectOne('/api/embroidery/jobs/4/status')
      .flush(null, { status: 404, statusText: 'Not found' });
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
    expect(page.querySelector('.missing a')).toBeTruthy();
    expect(page.querySelector('.success')).toBeNull();
  });

  it('starts a pending job with a 300-character note and focuses the saved result', () => {
    const { fixture, page, select, confirmation } = openEditor({ ...job, status: 'PENDING', orderStatus: 'APPROVED' });
    expect(Array.from(select.options, (option: HTMLOptionElement) => option.value))
      .toEqual(['', 'IN_PROGRESS', 'COMPLETED']);
    select.value = 'IN_PROGRESS';
    select.dispatchEvent(new Event('change'));
    const note = page.querySelector('textarea');
    note.value = 'a'.repeat(300);
    note.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    page.querySelector('dialog button.primary').click();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/embroidery/jobs/4/status');
    expect(request.request.body).toEqual({ status: 'IN_PROGRESS', note: note.value });
    request.flush({ job: { ...job, orderStatus: 'IN_PRODUCTION' }, history: [] });
    fixture.detectChanges();
    confirmation.dispatchEvent(new Event('close'));
    expect(page.querySelector('.success').textContent).toContain('in production');
    expect(document.activeElement).toBe(page.querySelector('.success'));
  });

  it('reloads the job when another employee completes it before our save', () => {
    const { fixture, page, dialog, confirmation } = openEditor();
    const editor = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    editor.save(editor.details()!.job, 'COMPLETED', 'My note', dialog, confirmation);
    http.expectOne('/api/embroidery/jobs/4/status').flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
    expect(page.querySelector('[aria-haspopup]')).toBeNull();
    http.expectOne({ method: 'GET', url: '/api/embroidery/jobs/4' }).flush({
      job: { ...job, status: 'COMPLETED', orderStatus: 'READY' },
      history: [{ status: 'COMPLETED', changedAt: job.receivedAt, note: 'Done', employee: 'Alex Gagnon' }],
    });
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]').textContent).toContain('Your update was not saved');
    expect(page.querySelector('[aria-current]').textContent).toContain('Completed');
    expect(page.querySelector('.history').textContent).toContain('Alex Gagnon');
    expect(page.querySelector('.order').textContent).toContain('Ready');
    expect(page.querySelector('[aria-haspopup]')).toBeNull();
    expect(page.querySelector('.success')).toBeNull();
    http.verify();
  });

  it('refreshes the order and history after saving', () => {
    const { fixture, page, select } = openEditor();
    function submit(status: string) {
      select.value = status;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      page.querySelector('dialog button.primary').click();
      const request = TestBed.inject(HttpTestingController).expectOne('/api/embroidery/jobs/4/status');
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({ status, note: null });
      return request;
    }
    expect(select.querySelector('[value="PENDING"]')).toBeNull();
    const note = page.querySelector('textarea');
    note.value = 'a'.repeat(301);
    note.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]').textContent).toContain('Maximum 300 characters.');
    note.value = '';
    note.dispatchEvent(new Event('input'));
    submit('COMPLETED').flush({
      job: { ...job, status: 'COMPLETED', orderStatus: 'READY' },
      history: [{ status: 'COMPLETED', changedAt: job.receivedAt, note: '<b>Checked</b>', employee: 'Alex Gagnon' }],
    });
    fixture.detectChanges();
    expect(page.querySelector('.order').textContent).toContain('Ready');
    expect(page.querySelector('.history .note').textContent).toContain('<b>Checked</b>');
    expect(page.querySelector('.history .note b')).toBeNull();
    expect(page.querySelector('.history').textContent).toContain('Alex Gagnon');
    expect(page.querySelector('[role=alert]')).toBeNull();
  });
});
