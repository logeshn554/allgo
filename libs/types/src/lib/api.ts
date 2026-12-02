import type { ISODateString } from './common';

export interface ValidationIssue {
  path: string;
  message: string;
  code?: string;
}

export interface ApiSuccessResponse<T> {
  data: T;
  timestamp: ISODateString;
  requestId?: string;
}

export interface ApiErrorResponse {
  statusCode: number;
  code: string;
  message: string;
  issues?: ValidationIssue[];
  path: string;
  timestamp: ISODateString;
  requestId?: string;
}
