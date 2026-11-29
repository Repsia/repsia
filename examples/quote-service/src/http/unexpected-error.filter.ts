import { type ArgumentsHost, Catch, HttpException, Logger } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";

@Catch()
export class UnexpectedErrorFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(UnexpectedErrorFilter.name);

  override catch(exception: unknown, host: ArgumentsHost): void {
    if (exception instanceof HttpException || isClientError(exception)) {
      super.catch(exception, host);
      return;
    }
    this.logger.error(`Request failed with ${describeWithoutPayload(exception)}`);
    super.catch(new HttpException("internal error", 500), host);
  }
}

function isClientError(exception: unknown): boolean {
  const status = readProperty(exception, "statusCode");
  return typeof status === "number" && status >= 400 && status < 500;
}

function describeWithoutPayload(exception: unknown): string {
  const code = readProperty(exception, "code");
  const name = exception instanceof Error ? exception.name : typeof exception;
  return typeof code === "string" ? `${name} ${code}` : name;
}

function readProperty(value: unknown, property: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, property) : undefined;
}
