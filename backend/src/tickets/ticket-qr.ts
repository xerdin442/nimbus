import * as QRCode from 'qrcode';
import { Secrets } from '@src/common/secrets';

/** The white margin is part of the picture, so a code still scans on a dark background. */
export const ticketQrPng = (token: string): Promise<Buffer> =>
  QRCode.toBuffer(token, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 320,
  });

/** Where an email loads a ticket's QR code from. */
export const ticketQrUrl = (token: string): string =>
  `${Secrets.API_URL}/api/qr/${token}`;
