import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { NOT_BLANK, NormalizeEmail, Trim } from '../common/validation.js';

/**
 * Public registration body. Only these three fields are allowed: the global
 * ValidationPipe (forbidNonWhitelisted) rejects "role", "id" or any other field.
 */
export class RegisterDto {
  @Trim()
  @IsString()
  @IsNotEmpty(NOT_BLANK)
  @Length(3, 80)
  fullName: string;

  @NormalizeEmail()
  @IsString()
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254)
  email: string;

  /** Not trimmed or altered in any way. */
  @IsString()
  @Length(8, 72)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/s, {
    message: 'password must contain at least one letter and one digit',
  })
  password: string;
}

export class LoginDto {
  @NormalizeEmail()
  @IsString()
  @IsEmail({}, { message: 'email must be a valid email address' })
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}
