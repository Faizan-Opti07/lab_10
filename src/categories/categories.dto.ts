import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import {
  NOT_BLANK,
  OptionalButNotNull,
  ToStrictBoolean,
  Trim,
} from '../common/validation.js';

export class CreateCategoryDto {
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(3, 50)
  name: string;

  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(10, 300)
  description: string;

  /** Must be a real JSON boolean; "true" (string) or 1 are rejected. Defaults to true. */
  @OptionalButNotNull()
  @IsBoolean()
  active?: boolean;
}

/** Same rules as creation; every field optional, empty body rejected by NonEmptyBodyPipe. */
export class UpdateCategoryDto {
  @OptionalButNotNull()
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(3, 50)
  name?: string;

  @OptionalButNotNull()
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(10, 300)
  description?: string;

  /** Send { "active": false } to deactivate a category. */
  @OptionalButNotNull()
  @IsBoolean()
  active?: boolean;
}

export class ListCategoriesQueryDto {
  /** Dispatcher only: include deactivated categories. */
  @IsOptional()
  @ToStrictBoolean()
  @IsBoolean({ message: 'includeInactive must be "true" or "false"' })
  includeInactive?: boolean;
}
