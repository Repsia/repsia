import { BadRequestException, type PipeTransform } from "@nestjs/common";
import type { z } from "zod";

export class SchemaValidationPipe<Output> implements PipeTransform<unknown, Output> {
  constructor(private readonly schema: z.ZodType<Output>) {}

  transform(value: unknown): Output {
    const result = this.schema.safeParse(value);
    if (result.success) {
      return result.data;
    }
    throw new BadRequestException({
      message: "invalid request",
      invalidFields: [...new Set(result.error.issues.map((issue) => issue.path.join(".")))],
    });
  }
}
