import { TestBed } from '@angular/core/testing';
import { OrderTracker, TrackerStep } from './order-tracker';

describe('OrderTracker', () => {
  function render(current: TrackerStep) {
    const fixture = TestBed.createComponent(OrderTracker);
    fixture.componentRef.setInput('current', current);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the seven steps of a pickup order in an ordered list', () => {
    const element = render('submitted');

    const list = element.querySelector('ol');
    expect(list?.getAttribute('aria-label')).toBe('Order status');
    expect([...list!.querySelectorAll('li')].map((step) => step.getAttribute('data-step'))).toEqual([
      'submitted', 'reviewed', 'estimateSent', 'approved', 'inProduction', 'ready', 'pickedUp',
    ]);
  });

  it('marks the current step, and the steps before it as done', () => {
    const element = render('approved');

    const current = element.querySelector('[aria-current="step"]');
    expect(current?.textContent?.trim()).toBe('Approved');
    expect(current?.classList).toContain('step-current');
    expect([...element.querySelectorAll('.step-done')].map((step) => step.textContent?.trim())).toEqual([
      'Submitted', 'Reviewed', 'Estimate sent',
    ]);
  });

  it('has nothing done before Submitted', () => {
    const element = render('submitted');

    expect(element.querySelectorAll('.step-done')).toHaveLength(0);
    expect(element.querySelectorAll('[aria-current]')).toHaveLength(1);
  });
});
