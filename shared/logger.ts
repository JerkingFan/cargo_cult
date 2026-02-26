/**
 * Централизованный логгер для всех микросервисов
 * Использует Winston с JSON форматом для структурированного логирования
 */

import winston from 'winston';
import path from 'path';

export interface LogContext {
  requestId?: string;
  userId?: string;
  service?: string;
  method?: string;
  url?: string;
  statusCode?: number;
  duration?: number;
  [key: string]: any;
}

/**
 * Создание логгера для сервиса
 */
export function createLogger(serviceName: string): winston.Logger {
  const logLevel = process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug');
  const logDir = process.env.LOG_DIR || './logs';

  // Формат для JSON логов (структурированный)
  const jsonFormat = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
    winston.format.errors({ stack: true }),
    winston.format.metadata({ fillExcept: ['message', 'level', 'timestamp', 'service'] }),
    winston.format.json()
  );

  // Формат для консоли (читаемый)
  const consoleFormat = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.colorize(),
    winston.format.printf(({ timestamp, level, message, service, ...metadata }) => {
      let msg = `${timestamp} [${service || serviceName}] ${level}: ${message}`;
      
      // Добавляем метаданные если они есть
      const metaKeys = Object.keys(metadata).filter(key => 
        !['requestId', 'userId', 'method', 'url', 'statusCode', 'duration'].includes(key)
      );
      
      if (metadata.requestId) msg += ` [requestId: ${metadata.requestId}]`;
      if (metadata.userId) msg += ` [userId: ${metadata.userId}]`;
      if (metadata.method && metadata.url) msg += ` ${metadata.method} ${metadata.url}`;
      if (metadata.statusCode) msg += ` [${metadata.statusCode}]`;
      if (metadata.duration) msg += ` [${metadata.duration}ms]`;
      
      if (metaKeys.length > 0) {
        msg += ` ${JSON.stringify(Object.fromEntries(metaKeys.map(k => [k, metadata[k]])))}`;
      }
      
      return msg;
    })
  );

  const transports: winston.transport[] = [
    // Консольный вывод (всегда)
    new winston.transports.Console({
      format: process.env.NODE_ENV === 'production' ? jsonFormat : consoleFormat,
      level: logLevel,
    }),
  ];

  // Файловые транспорты (только в production или если указан LOG_DIR)
  if (process.env.NODE_ENV === 'production' || process.env.LOG_DIR) {
    // Логи ошибок
    transports.push(
      new winston.transports.File({
        filename: path.join(logDir, `${serviceName}-error.log`),
        level: 'error',
        format: jsonFormat,
        maxsize: 10485760, // 10MB
        maxFiles: 5,
      })
    );

    // Все логи
    transports.push(
      new winston.transports.File({
        filename: path.join(logDir, `${serviceName}-combined.log`),
        format: jsonFormat,
        maxsize: 10485760, // 10MB
        maxFiles: 5,
      })
    );
  }

  const logger = winston.createLogger({
    level: logLevel,
    defaultMeta: { service: serviceName },
    transports,
    // Обработка необработанных исключений
    exceptionHandlers: process.env.NODE_ENV === 'production' ? [
      new winston.transports.File({
        filename: path.join(logDir, `${serviceName}-exceptions.log`),
        format: jsonFormat,
      }),
    ] : undefined,
    // Обработка необработанных промисов
    rejectionHandlers: process.env.NODE_ENV === 'production' ? [
      new winston.transports.File({
        filename: path.join(logDir, `${serviceName}-rejections.log`),
        format: jsonFormat,
      }),
    ] : undefined,
  });

  return logger;
}

/**
 * Расширенный логгер с поддержкой контекста
 */
export class ContextLogger {
  private logger: winston.Logger;
  private defaultContext: LogContext;

  constructor(logger: winston.Logger, defaultContext: LogContext = {}) {
    this.logger = logger;
    this.defaultContext = defaultContext;
  }

  /**
   * Создание дочернего логгера с дополнительным контекстом
   */
  child(context: LogContext): ContextLogger {
    return new ContextLogger(this.logger, { ...this.defaultContext, ...context });
  }

  /**
   * Логирование с контекстом
   */
  private log(level: string, message: string, context?: LogContext) {
    const mergedContext = { ...this.defaultContext, ...context };
    (this.logger as any)[level](message, mergedContext);
  }

  error(message: string, context?: LogContext): void {
    this.log('error', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.log('warn', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.log('info', message, context);
  }

  debug(message: string, context?: LogContext): void {
    this.log('debug', message, context);
  }

  verbose(message: string, context?: LogContext): void {
    this.log('verbose', message, context);
  }
}

/**
 * Создание логгера с контекстом для сервиса
 */
export function createContextLogger(serviceName: string, defaultContext?: LogContext): ContextLogger {
  const logger = createLogger(serviceName);
  return new ContextLogger(logger, defaultContext);
}

