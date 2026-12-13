import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { trace } from '../request-context';

/** STAGE 4 — Pipe. Turns ":id" route params into positive integers. */
@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    const id = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id < 1) {
      trace('pipe', 'ParseIdPipe', `rejected id "${value}"`);
      throw new BadRequestException(`"${value}" is not a valid id. Use a positive whole number.`);
    }
    trace('pipe', 'ParseIdPipe', `id "${value}" -> ${id}`);
    return id;
  }
}
