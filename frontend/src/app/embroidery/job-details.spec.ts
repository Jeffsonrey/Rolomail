import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccountService } from '../auth/account.service';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { JobDetails } from './job-details';

describe('JobDetails', () => {
  const job = { id: 4, status: 'IN_PROGRESS', orderStatus: 'REVIEWED', receivedAt: '2026-11-05' };
  function details(role: string, failure?: number, item = job) {
    TestBed.configureTestingModule({ providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: AccountService, useValue: { account: () => ({ role }) } },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '4' })) } },
    ] });
    const fixture = TestBed.createComponent(JobDetails);
    const request = TestBed.inject(HttpTestingController).expectOne('/api/embroidery/jobs/4');
    if (failure) request.flush(null, { status: failure, statusText: 'Request failed' });
    else request.flush({ job: item, history: [] });
    fixture.detectChanges();
    return fixture;
  }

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

  it('identifies caps and shows the sales representative and colour without inventing stitch instructions', () => {
    const cap = { ...job, category: 'ACCESSORIES', product: 'Baseball cap', place: 'BIG_FRONT',
      salesRep: 'Marc Tremblay', colour: 'Black', size: 'One size', quantity: 15, dstFilename: 'bouchard-logo.dst' };
    const page = details('EMBROIDERY_EMPLOYEE', undefined, cap).nativeElement;
    expect(page.querySelector('.diagram .cap').dataset.place).toBe('BIG_FRONT');
    expect(page.querySelector('.sub').textContent).toContain('Marc Tremblay');
    expect(page.querySelector('.fields').textContent).toContain('Black');
    expect(page.textContent).toContain('No text');
    expect(page.textContent).toContain('bouchard-logo.dst');
  });

  it('keeps sales access read-only', () => {
    const page = details('SALES_REPRESENTATIVE').nativeElement;
    expect(page.querySelector('section button')).toBeNull();
    expect(page.textContent).toContain('EMB-4');
  });

  it('shows conflicts and refreshes the order and history after saving', () => {
    const fixture = details('EMBROIDERY_EMPLOYEE');
    const page = fixture.nativeElement;
    const dialog = page.querySelector('dialog');
    page.querySelectorAll('dialog')[1].showModal = () => {};
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    page.querySelector('section button').click();
    fixture.detectChanges();
    const select = page.querySelector('dialog select');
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
    submit('COMPLETED').flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]').textContent).toBe('Status can only move forward.');
    expect(page.querySelector('[aria-current]').textContent).toContain('In progress');
    submit('COMPLETED').flush({
      job: { ...job, status: 'COMPLETED', orderStatus: 'READY' },
      history: [{ status: 'COMPLETED', changedAt: job.receivedAt, note: 'Checked', employee: 'Alex Gagnon' }],
    });
    fixture.detectChanges();
    expect(page.querySelector('.order').textContent).toContain('Ready');
    expect(page.querySelector('.history').textContent).toContain('Checked');
    expect(page.querySelector('.history').textContent).toContain('Alex Gagnon');
    expect(page.querySelector('[role=alert]')).toBeNull();
  });
});
