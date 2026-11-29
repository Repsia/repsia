import { BadGatewayException } from "@nestjs/common";

export const providerTimeoutMilliseconds = 2000;

export function providerUnavailable(): BadGatewayException {
  return new BadGatewayException("rate provider unavailable");
}
