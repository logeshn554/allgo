import { BadRequestException } from '@nestjs/common';
import { ERROR_CODES } from '@org/constants';
import type { ValidationIssue } from '@org/types';
import { createZodValidationPipe, ZodValidationPipe } from 'nestjs-zod';
import type { ZodError } from 'zod';

function formatZodIssues(error: ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));
}

export const AppZodValidationPipe: typeof ZodValidationPipe = createZodValidationPipe({
  createValidationException: (error: unknown) => {
    const zodError = error as ZodError;
    const issues = Array.isArray(zodError?.issues) ? formatZodIssues(zodError) : [];

    return new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Validation failed',
      issues,
    });
  },
});
