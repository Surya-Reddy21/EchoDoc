import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
      const metadata = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
      const symbol = stack ? `\n${stack}` : '';
      return `${timestamp} ${level.toUpperCase()}: ${message}${metadata}${symbol}`;
    }),
  ),
  transports: [new winston.transports.Console()],
});

export default logger;
