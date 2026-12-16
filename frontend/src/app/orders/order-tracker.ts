import { Component, computed, input } from '@angular/core';

/** The steps of a pickup order, as the client sees them (Figma component "Order tracker", UC-16). */
export type TrackerStep = 'submitted' | 'reviewed' | 'estimateSent' | 'approved' | 'inProduction' | 'ready' | 'pickedUp';

const STEPS: TrackerStep[] = ['submitted', 'reviewed', 'estimateSent', 'approved', 'inProduction', 'ready', 'pickedUp'];

/**
 * Where a pickup order is, step by step (Figma "Order tracker"). ROL-29 shows it at Submitted on the confirmation;
 * order tracking (ROL-53) can pass the other steps.
 */
@Component({
  selector: 'app-order-tracker',
  templateUrl: './order-tracker.html',
  styleUrl: './order-tracker.css',
})
export class OrderTracker {
  readonly current = input.required<TrackerStep>();

  protected readonly steps = STEPS;
  protected readonly currentIndex = computed(() => STEPS.indexOf(this.current()));
}
