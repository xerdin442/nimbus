import {
  createLogger,
  format,
  Logger as WinstonLogger,
  transports,
} from 'winston';
import { utilities as nestWinstonUtilities } from 'nest-winston';

// A deployed container keeps its console output, and its own files vanish with it.
const writeFiles = process.env.NODE_ENV !== 'production';

const { combine, timestamp, label, json } = format;

const fileFormat = (context: string) =>
  combine(label({ label: context }), timestamp(), json());

const consoleFormat = (context: string) =>
  combine(
    timestamp(),
    nestWinstonUtilities.format.nestLike(context, {
      colors: true,
      prettyPrint: true,
    }),
  );

export const Logger = (context: string): WinstonLogger => {
  return createLogger({
    level: 'debug',
    transports: [
      ...(writeFiles
        ? [
            new transports.File({
              filename: 'error.log',
              level: 'error',
              dirname: './logs',
              format: fileFormat(context),
            }),
            new transports.File({
              filename: 'combined.log',
              dirname: './logs',
              format: fileFormat(context),
            }),
          ]
        : []),
      new transports.Console({
        format: consoleFormat(context),
      }),
    ],
  });
};

export const RequestLogger: WinstonLogger = createLogger({
  level: 'info',
  format: fileFormat('HTTP'),
  transports: [
    writeFiles
      ? new transports.File({ filename: 'requests.log', dirname: './logs' })
      : new transports.Console(),
  ],
});
