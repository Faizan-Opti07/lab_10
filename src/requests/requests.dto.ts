import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PAGINATION, Priority, RequestStatus } from '../common/enums.js';
import {
  NOT_BLANK,
  OptionalButNotNull,
  ToStrictInt,
  Trim,
} from '../common/validation.js';

const PRIORITY_MSG = {
  message: `priority must be one of: ${Object.values(Priority).join(', ')}`,
};
const STATUS_MSG = {
  message: `status must be one of: ${Object.values(RequestStatus).join(', ')}`,
};

/**
 * Body for POST /api/requests. The server sets id, requesterId, status (OPEN) and timestamps;
 * sending any of those (or any unknown field) is rejected with 400.
 */
export class CreateRequestDto {
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(5, 100)
  title: string;

  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(20, 1000)
  description: string;

  @IsInt()
  @Min(1)
  categoryId: number;

  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(2, 80)
  building: string;

  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(1, 30)
  room: string;

  @IsEnum(Priority, PRIORITY_MSG)
  priority: Priority;
}

/** Body for PATCH /api/requests/:id. Same rules as creation, every field optional. */
export class UpdateRequestDto {
  @OptionalButNotNull()
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(5, 100)
  title?: string;

  @OptionalButNotNull()
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(20, 1000)
  description?: string;

  @OptionalButNotNull()
  @IsInt()
  @Min(1)
  categoryId?: number;

  @OptionalButNotNull()
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(2, 80)
  building?: string;

  @OptionalButNotNull()
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(1, 30)
  room?: string;

  @OptionalButNotNull()
  @IsEnum(Priority, PRIORITY_MSG)
  priority?: Priority;
}

export class AssignRequestDto {
  @IsInt()
  @Min(1)
  technicianId: number;
}

export class ResolveRequestDto {
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(20, 1000)
  resolutionNote: string;
}

export class ReopenRequestDto {
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(10, 500)
  reason: string;
}

export class FeedbackDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @OptionalButNotNull()
  @Trim()
  @IsString()
  @MaxLength(500)
  comment?: string;
}

/** Query for GET /api/requests. Numbers are converted explicitly and range-checked. */
export class ListRequestsQueryDto {
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @ToStrictInt()
  @IsInt()
  @Min(1)
  categoryId?: number;

  @IsOptional()
  @IsEnum(RequestStatus, STATUS_MSG)
  status?: RequestStatus;

  @IsOptional()
  @IsEnum(Priority, PRIORITY_MSG)
  priority?: Priority;

  @IsOptional()
  @ToStrictInt()
  @IsInt()
  @Min(1)
  page: number = PAGINATION.DEFAULT_PAGE;

  @IsOptional()
  @ToStrictInt()
  @IsInt()
  @Min(1)
  @Max(PAGINATION.MAX_LIMIT)
  limit: number = PAGINATION.DEFAULT_LIMIT;
}
