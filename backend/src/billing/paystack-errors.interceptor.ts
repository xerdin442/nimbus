import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { catchError, Observable } from 'rxjs';
import { CodedException } from '@src/common/errors';
import { Logger } from '@src/common/logger';
import { PaymentProviderError } from '@src/payments/providers/payment-provider.interface';

/** Says when Paystack is the reason a billing change failed, rather than Nimbus. */
@Injectable()
export class PaystackErrorsInterceptor implements NestInterceptor {
  private readonly logger = Logger(PaystackErrorsInterceptor.name);

  intercept(_: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (!(error instanceof PaymentProviderError)) throw error;

        this.logger.error(`Billing request failed: ${error.message}`);
        if (error.kind === 'rejected') {
          throw new CodedException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'payment_provider_rejected',
            error.message,
          );
        }
        // A bad key is Nimbus's to fix, so an owner is only told to try again.
        throw new CodedException(
          HttpStatus.BAD_GATEWAY,
          'payment_provider_unavailable',
          'Paystack is unavailable. Try again shortly.',
        );
      }),
    );
  }
}
