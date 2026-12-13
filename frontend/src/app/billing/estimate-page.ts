import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { LanguageService } from '../i18n/language.service';
import { Estimate, EstimateLine, EstimateService } from './estimate.service';

type Problem =
  | 'orderNotFound'
  | 'loadFailed'
  | 'notReviewed'
  | 'standardOnly'
  | 'empty'
  | 'sizeNotPriced'
  | 'exists'
  | 'generateFailed'
  | null;

const GST_PERCENT = 5;
const QST_PERCENT = 9.975;

/**
 * The standard estimate of a reviewed order (ROL-75, Figma BL-S3c): one line per product, the embroidery line, both
 * discounts, the subtotal after discounts, GST and QST. The backend does every calculation; this page only shows it.
 */
@Component({
  selector: 'app-estimate-page',
  templateUrl: './estimate-page.html',
  styleUrl: './estimate-page.css',
})
export class EstimatePage implements OnInit {
  private readonly estimates = inject(EstimateService);
  private readonly route = inject(ActivatedRoute);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly locale = inject(LanguageService).current === 'fr' ? 'fr-CA' : 'en-CA';
  private readonly money = new Intl.NumberFormat(this.locale, { style: 'currency', currency: 'CAD' });
  private readonly percentFormat = new Intl.NumberFormat(this.locale, { style: 'percent', maximumFractionDigits: 3 });

  protected estimate: Estimate | null = null;
  protected loading = true;
  protected generating = false;
  protected generated = false;
  /** Someone else generated it first: the open estimate is shown instead (BR-03). */
  protected alreadyOpen = false;
  protected problem: Problem = null;
  protected orderId = 0;
  protected readonly gstPercent = this.percent(GST_PERCENT);
  protected readonly qstPercent = this.percent(QST_PERCENT);

  ngOnInit(): void {
    this.orderId = Number(this.route.snapshot.paramMap.get('orderId'));
    this.estimates.latest(this.orderId).subscribe({
      next: (estimate) => this.show(estimate),
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        if (error.status === 404 && error.error?.code === 'order_not_found') {
          this.problem = 'orderNotFound';
        } else if (error.status !== 404) {
          this.problem = 'loadFailed';
        }
        this.changeDetector.markForCheck();
      },
    });
  }

  protected generate(): void {
    if (this.generating) {
      return;
    }
    this.generating = true;
    this.problem = null;
    this.estimates.generate(this.orderId).subscribe({
      next: (estimate) => {
        this.generating = false;
        this.generated = true;
        this.show(estimate);
      },
      error: (error: HttpErrorResponse) => {
        if (error.error?.code === 'estimate_exists') {
          this.showOpenEstimate();
          return;
        }
        this.generating = false;
        this.problem = this.refusal(error);
        this.changeDetector.markForCheck();
      },
    });
  }

  private showOpenEstimate(): void {
    this.estimates.latest(this.orderId).subscribe({
      next: (estimate) => {
        this.generating = false;
        this.alreadyOpen = true;
        this.show(estimate);
      },
      error: () => {
        this.generating = false;
        this.problem = 'exists';
        this.changeDetector.markForCheck();
      },
    });
  }

  protected amount(value: number): string {
    return this.money.format(value);
  }

  /** A discount, shown as a negative amount. */
  protected minus(value: number): string {
    return this.money.format(-value);
  }

  protected percent(value: number): string {
    return this.percentFormat.format(value / 100);
  }

  /** Product lines keep the product name and size; the embroidery and conversion fee lines get a translated name. */
  protected description(line: EstimateLine): string {
    switch (line.type) {
      case 'EMBROIDERY':
        return $localize`:@@estimate.embroideryLine:Embroidery`;
      case 'CONVERSION_FEE':
        return $localize`:@@estimate.conversionFeeLine:Logo conversion (DST)`;
      default:
        return line.description;
    }
  }

  protected statusLabel(status: Estimate['status']): string {
    switch (status) {
      case 'DRAFT':
        return $localize`:@@estimate.statusDraft:Draft`;
      case 'SENT':
        return $localize`:@@estimate.statusSent:Sent`;
      case 'APPROVED':
        return $localize`:@@estimate.statusApproved:Approved`;
      case 'DECLINED':
        return $localize`:@@estimate.statusDeclined:Declined`;
    }
  }

  private show(estimate: Estimate): void {
    this.estimate = estimate;
    this.loading = false;
    this.changeDetector.markForCheck();
  }

  private refusal(error: HttpErrorResponse): Problem {
    switch (error.error?.code) {
      case 'order_not_found':
        return 'orderNotFound';
      case 'order_not_reviewed':
        return 'notReviewed';
      case 'standard_client_only':
        return 'standardOnly';
      case 'order_empty':
        return 'empty';
      case 'size_not_priced':
        return 'sizeNotPriced';
      default:
        return 'generateFailed';
    }
  }
}
